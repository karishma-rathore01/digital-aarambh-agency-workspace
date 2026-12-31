import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PinContext } from "@/lib/founder-pin.server";

const api = vi.hoisted(() => ({ from: vi.fn(), pin: vi.fn(), status: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: api.from } }));
vi.mock("@/lib/founder-pin.server", () => ({
  assertFounderPinSession: api.pin,
  loadFounderPinStatus: api.status,
}));
import { attendanceReport, founderAttendanceSummary, memberDetails, readAttendanceNote, writeAttendanceNote, saveMemberDetails } from "@/lib/workspace-mvp.server";
import { memberDetailsSchema } from "@/lib/workspace-mvp";

const ctx = (role: "founder" | "member") =>
  ({
    userId: "boss",
    claims: {},
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role }, error: null }) }) }),
      }),
    },
  }) as unknown as PinContext;

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let detailsMissing: boolean;
let failing: string | null;
const realColumns: Record<string, string[]> = {
  clients: ["id", "business_name", "category", "location", "status", "created_at", "assignee_id"],
  workspace_task_assignees: ["task_id", "member_id", "workspace_tasks!inner(status)"],
};
let upserts: [string, Row][];
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-10T06:00:00Z") });
  api.status.mockResolvedValue({ role: "founder", verified: true });
  detailsMissing = false;
  failing = null;
  upserts = [];
  const worked = (date: string) => ({
    member_id: "priya", work_date: date, status: "present",
    clock_in_at: `${date}T10:00:00+05:30`, clock_out_at: `${date}T18:00:00+05:30`,
  });
  tables = {
    user_roles: [{ user_id: "priya", role: "member" }, { user_id: "boss", role: "founder" }],
    profiles: [
      { id: "priya", full_name: "Priya", email: "p@example.com", created_at: "2026-11-27T04:00:00Z" },
      { id: "boss", full_name: "Boss", email: "b@example.com", created_at: "2026-11-01T04:00:00Z" },
    ],
    workspace_member_details: [],
    workspace_member_classifications: [{ member_id: "priya", seniority: "intern", department: "sales_marketing" }],
    workspace_attendance: [worked("2026-11-30"), worked("2026-12-01"),
      { member_id: "arjun", work_date: "2026-11-21", status: "present", clock_in_at: null, clock_out_at: null }],
    workspace_leave_requests: [],
    workspace_task_assignees: [
      { member_id: "priya", "workspace_tasks.status": "done" },
      { member_id: "priya", "workspace_tasks.status": "done" },
      { member_id: "priya", "workspace_tasks.status": "todo" },
      { member_id: "arjun", "workspace_tasks.status": "done" },
    ],
  };
  api.from.mockImplementation((table: string) => {
    let rows = [...(tables[table] ?? [])];
    let error = table === "workspace_member_details" && detailsMissing ? { code: "PGRST205" }
      : failing === table ? { code: "57014" } : null;
    const keep = (test: (row: Row) => boolean) => ((rows = rows.filter(test)), q);
    const q = {
      select: (columns = "*") => {
        // Like the real database: asking for a column that does not exist is an error.
        const known = realColumns[table];
        if (known && columns !== "*" && columns.split(",").some((column) => !known.includes(column)))
          error = { code: "42703" };
        return q;
      },
      order: (key: string) => (rows.sort((a, b) => String(a[key]).localeCompare(String(b[key]))), q),
      limit: (n: number) => ((rows = rows.slice(0, n)), q),
      lte: (k: string, v: string) => keep((r) => String(r[k]) <= v),
      eq: (k: string, v: unknown) => keep((r) => r[k] === v),
      neq: (k: string, v: unknown) => keep((r) => r[k] !== v),
      in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k])),
      gte: (k: string, v: string) => keep((r) => String(r[k]) >= v),
      lt: (k: string, v: string) => keep((r) => String(r[k]) < v),
      upsert: async (value: Row) => (upserts.push([table, value]), { error }),
      maybeSingle: async () => ({ data: rows[0] ?? null, error }),
      then: (done: (value: unknown) => unknown) =>
        Promise.resolve({ data: error ? null : rows, error, count: rows.length }).then(done),
    };
    return q;
  });
  return () => vi.useRealTimers();
});

describe("member details", () => {
  it("adds up every month since joining, with completed tasks", async () => {
    const details = await memberDetails(ctx("founder"), "priya");
    expect(details).toMatchObject({
      name: "Priya", email: "p@example.com", seniority: "intern", department: "sales_marketing",
      joinedOn: "2026-11-27", joinedSaved: false, dateOfBirth: null, ready: true,
      tasks: { completed: 2, pending: 1 },
      // Absent: 27 and 28 November, then 2 to 9 December without Sunday the 6th.
      attendance: { present: 2, absent: 9, leave: 0, minutes: 960 },
    });
  });

  it("uses the saved joining date here and in the monthly report", async () => {
    tables["workspace_member_details"] = [
      { member_id: "priya", joined_on: "2026-12-08", date_of_birth: "2002-04-15" },
    ];
    expect(await memberDetails(ctx("founder"), "priya")).toMatchObject({
      joinedOn: "2026-12-08", joinedSaved: true, dateOfBirth: "2002-04-15",
      // 8 and 9 December only: the two earlier records no longer count.
      attendance: { present: 0, absent: 2, minutes: 0 },
      recordsBeforeJoining: 2,
    });
    const report = await attendanceReport(ctx("founder"), "2026-12");
    expect(report.items[0]).toMatchObject({ name: "Priya", present: 0, absent: 2, minutes: 0 });
  });

  it("shows the day table from the joining date, not as absent before it", async () => {
    const priya = async (date: string) =>
      (await founderAttendanceSummary(ctx("founder"), date)).items.find((row) => row.name === "Priya");
    // No saved date: the account was created on 27 November.
    expect(await priya("2026-11-26")).toMatchObject({ status: "not_joined", joinedOn: "2026-11-27" });
    expect(await priya("2026-11-27")).toMatchObject({ status: "absent" });
    tables["workspace_member_details"] = [{ member_id: "priya", joined_on: "2026-12-08", date_of_birth: null }];
    expect(await priya("2026-12-01")).toMatchObject({ status: "not_joined", recorded: "present" });
    expect(await priya("2026-12-08")).toMatchObject({ status: "absent" });
    // Someone who joined long ago is not absent on days before attendance began.
    tables["workspace_member_details"] = [{ member_id: "priya", joined_on: "2025-01-01", date_of_birth: null }];
    expect(await priya("2026-11-20")).toMatchObject({ status: "unmarked" });
  });

  it("lists the tasks added on that India day for each person assigned", async () => {
    const added = (id: string, created_at: string) =>
      ({ id, title: id, status: "todo", client_id: "c", due_on: null, created_at });
    tables["clients"] = [{ id: "c", business_name: "Lotus Resort" }];
    tables["workspace_tasks"] = [
      added("night before", "2026-12-07T18:29:00.000Z"),
      added("just after midnight", "2026-12-07T18:31:00.000Z"),
      added("late evening", "2026-12-08T18:29:00.000Z"),
      added("next day", "2026-12-08T18:31:00.000Z"),
      added("for someone else", "2026-12-08T06:00:00.000Z"),
    ];
    tables["workspace_task_assignees"] = tables["workspace_tasks"]!.map((task) => ({
      task_id: task["id"], member_id: task["id"] === "for someone else" ? "arjun" : "priya",
    }));
    const { items } = await founderAttendanceSummary(ctx("founder"), "2026-12-08");
    const work = items.find((item) => item.name === "Priya")!.work!;
    expect(work.map((item) => item.title)).toEqual(["just after midnight", "late evening"]);
    expect(work[0]).toMatchObject({ client: "Lotus Resort", details: null });
  });

  it("still shows attendance when the tasks cannot be loaded", async () => {
    failing = "workspace_tasks";
    const { items } = await founderAttendanceSummary(ctx("founder"), "2026-12-01");
    expect(items[0]).toMatchObject({ name: "Priya", status: "present", work: null });
  });

  it("still opens before the SQL is run, and shows no attendance for the Founder", async () => {
    detailsMissing = true;
    expect(await memberDetails(ctx("founder"), "boss")).toMatchObject({
      ready: false, access: "founder", attendance: null, joinedOn: "2026-11-01",
    });
  });

  it("saves dates and role together, for the Founder only", async () => {
    const input = {
      member_id: "priya",
      dates: { joined_on: "2026-11-20", date_of_birth: null },
      work: { seniority: "team_member" as const, department: "video_editor" as const },
    };
    await expect(saveMemberDetails(ctx("member"), input)).rejects.toThrow("access");
    expect(upserts).toHaveLength(0);
    await saveMemberDetails(ctx("founder"), input);
    expect(upserts.map(([table]) => table)).toEqual(["workspace_member_details", "workspace_member_classifications"]);
    expect(upserts[0]![1]).toMatchObject({ member_id: "priya", joined_on: "2026-11-20", date_of_birth: null });
  });

  it("allows a future joining date, but not a future birth date or a mistyped year", () => {
    const check = (joined_on: string | null, date_of_birth: string | null) =>
      memberDetailsSchema.safeParse({
        member_id: "9b922878-f8bf-4d82-80c9-dc40d2038bde", dates: { joined_on, date_of_birth },
      }).success;
    expect([check("2027-01-04", null), check("2026-01-01", "2001-01-01"), check(null, null)]).toEqual([true, true, true]);
    expect([check("2028-01-01", "2027-01-01"), check("2020-01-01", "2021-01-01"), check("2207-01-04", null)])
      .toEqual([false, false, false]);
  });

  it("shows someone joining next year as not joined yet, never absent", async () => {
    tables["workspace_member_details"] = [{ member_id: "priya", joined_on: "2027-01-04", date_of_birth: null }];
    expect((await founderAttendanceSummary(ctx("founder"), "2026-12-09")).items[0])
      .toMatchObject({ name: "Priya", status: "not_joined", joinedOn: "2027-01-04" });
    expect((await attendanceReport(ctx("founder"), "2026-12")).items[0]).toMatchObject({ present: 0, absent: 0, minutes: 0 });
    expect(await memberDetails(ctx("founder"), "priya")).toMatchObject({
      joinedOn: "2027-01-04", joinedSaved: true, attendance: { present: 0, absent: 0 }, recordsBeforeJoining: 2,
    });
  });

  it("lets everyone read the attendance note, but only the Founder change it", async () => {
    tables["workspace_attendance_note"] = [{ singleton: true, note: "Office closes at 6 pm" }];
    expect(await readAttendanceNote(ctx("member"))).toEqual({ note: "Office closes at 6 pm" });
    await expect(writeAttendanceNote(ctx("member"), "Mine")).rejects.toThrow("access");
    expect(upserts).toHaveLength(0);
    await writeAttendanceNote(ctx("founder"), "Holiday on Friday");
    expect(upserts[0]).toMatchObject(["workspace_attendance_note", { singleton: true, note: "Holiday on Friday" }]);
  });
});
