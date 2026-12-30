import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PinContext } from "@/lib/founder-pin.server";
import { formatWorked, monthDays, monthTotals, workedMinutes } from "@/lib/attendance-report";

const api = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), pin: vi.fn(), status: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: api.from, rpc: api.rpc },
}));
vi.mock("@/lib/founder-pin.server", () => ({
  assertFounderPinSession: api.pin,
  loadFounderPinStatus: api.status,
}));
import {
  attendanceReport,
  cancelMyLeave,
  founderAttendanceSummary,
  requestLeave,
  saveAttendanceDay,
} from "@/lib/workspace-mvp.server";

const ctx = (role: "founder" | "member") =>
  ({
    userId: role === "founder" ? "boss" : "priya",
    claims: {},
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role }, error: null }) }) }),
      }),
    },
  }) as unknown as PinContext;

const at = (date: string, time: string) => `${date}T${time}:00+05:30`;
const worked = (date: string, from = "10:00", to: string | null = "18:30") => ({
  date, status: "present", clock_in_at: at(date, from), clock_out_at: to && at(date, to),
});

describe("month totals", () => {
  const base = { month: "2026-12", today: "2026-12-10", from: "2026-11-21", days: [], leaves: [] };

  it("counts working days up to yesterday as absent, without Sundays or today", () => {
    // 1 to 9 December 2026 holds one Sunday, the 6th.
    expect(monthTotals(monthDays(base))).toMatchObject({ absent: 8, present: 0, leave: 0 });
  });

  it("describes every date for the calendar", () => {
    const days = monthDays({ ...base, days: [worked("2026-12-01"), worked("2026-12-02", "10:00", null)] });
    expect(days).toHaveLength(31);
    expect(days.slice(0, 6).map((day) => day.state)).toEqual([
      "present", "no_clock_out", "absent", "absent", "absent", "none",
    ]);
    expect(days[0]!.minutes).toBe(510);
    expect(days.slice(9).every((day) => day.state === "none")).toBe(true);
  });

  it("does not count days before someone joined", () => {
    expect(monthTotals(monthDays({ ...base, from: "2026-12-08" })).absent).toBe(2);
  });

  it("adds present, absent, leave, missing clock outs and hours separately", () => {
    const totals = monthTotals(monthDays({
      ...base,
      from: "2026-12-10",
      days: [
        worked("2026-12-01"),
        { ...worked("2026-12-02", "10:00", "14:00"), status: "half_day" },
        worked("2026-12-03", "10:00", null),
        { date: "2026-12-04", status: "leave", clock_in_at: null, clock_out_at: null },
        { date: "2026-12-05", status: "absent", clock_in_at: null, clock_out_at: null },
        { date: "2026-12-07", status: "holiday", clock_in_at: null, clock_out_at: null },
        worked("2026-12-10", "10:00", null),
      ],
      leaves: [{ start_date: "2026-12-08", end_date: "2026-12-12" }],
    }));
    expect(totals).toEqual({ present: 3, absent: 1, leave: 3, noClockOut: 1, minutes: 750 });
    expect(formatWorked(totals.minutes)).toBe("12h 30m");
  });

  it("never returns negative time", () => {
    expect(workedMinutes(at("2026-12-01", "18:00"), at("2026-12-01", "10:00"))).toBe(0);
  });
});

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let writes: { table: string; kind: string; value: Row; filters: unknown[] }[];
let updateFinds: boolean;
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-10T06:00:00Z") });
  api.status.mockResolvedValue({ role: "founder", verified: true });
  api.rpc.mockResolvedValue({ error: null });
  updateFinds = true;
  writes = [];
  tables = {
    user_roles: [{ user_id: "priya", role: "member" }, { user_id: "arjun", role: "member" }],
    profiles: [
      { id: "priya", full_name: "Priya", created_at: "2026-11-01T00:00:00Z" },
      { id: "arjun", full_name: "Arjun", created_at: "2026-12-08T04:00:00Z" },
    ],
    workspace_attendance: [
      { member_id: "priya", work_date: "2026-12-01", status: "present",
        clock_in_at: at("2026-12-01", "10:00"), clock_out_at: at("2026-12-01", "18:00") },
    ],
    workspace_leave_requests: [
      { id: "l1", member_id: "arjun", start_date: "2026-12-10", end_date: "2026-12-11", reason: "Sick leave", status: "pending" },
    ],
  };
  api.from.mockImplementation((table: string) => {
    let rows = tables[table] ?? [];
    let write: (typeof writes)[number] | null = null;
    const keep = (test: (row: Row) => boolean, note: unknown) => {
      if (write) write.filters.push(note);
      else rows = rows.filter(test);
      return q;
    };
    const start = (kind: string, value: Row) => {
      write = { table, kind, value, filters: [] };
      writes.push(write);
      return q;
    };
    const q = {
      select: () => q,
      order: () => q,
      limit: () => q,
      eq: (k: string, v: unknown) => keep((r) => r[k] === v, [k, v]),
      is: (k: string, v: unknown) => keep((r) => r[k] === v, [k, v]),
      not: (k: string) => keep((r) => r[k] !== null, k),
      in: (k: string, v: unknown[]) => keep((r) => v.includes(r[k]), k),
      gte: (k: string, v: string) => keep((r) => String(r[k]) >= v, k),
      lte: (k: string, v: string) => keep((r) => String(r[k]) <= v, k),
      lt: (k: string, v: string) => keep((r) => String(r[k]) < v, k),
      insert: (value: Row) => start("insert", value),
      update: (value: Row) => start("update", value),
      maybeSingle: async () => ({
        data: write ? (updateFinds ? { id: "x" } : null) : (rows[0] ?? null), error: null,
      }),
      then: (done: (value: unknown) => unknown) =>
        Promise.resolve({ data: rows, error: null, count: rows.length }).then(done),
    };
    return q;
  });
  return () => vi.useRealTimers();
});

describe("attendance report", () => {
  it("lists every member for the Founder", async () => {
    const report = await attendanceReport(ctx("founder"), "2026-12");
    expect(report.items).toMatchObject([
      { name: "Arjun", present: 0, absent: 2, leave: 1, minutes: 0 },
      { name: "Priya", present: 1, absent: 7, leave: 0, minutes: 480 },
    ]);
  });
  it("gives a member only their own totals", async () => {
    const report = await attendanceReport(ctx("member"), "2026-12");
    expect(report.items.map((row) => row.name)).toEqual(["Priya"]);
  });
});

describe("Founder table", () => {
  it("shows a new leave request as on leave straight away", async () => {
    const { items } = await founderAttendanceSummary(ctx("founder"), "2026-12-10");
    expect(items.find((row) => row.name === "Arjun")).toMatchObject({
      status: "leave", id: null, leave: { status: "pending", reason: "Sick leave" },
    });
    expect(items.find((row) => row.name === "Priya")).toMatchObject({ status: "unmarked", leave: null });
  });

  it("creates a record for a day that has none", async () => {
    await saveAttendanceDay(ctx("founder"), {
      member_id: "priya", date: "2026-12-09", status: "present", clockIn: "10:00", clockOut: "18:00", seen: null,
    });
    expect(api.pin).toHaveBeenCalled();
    expect(writes[0]).toMatchObject({
      kind: "insert",
      value: { member_id: "priya", work_date: "2026-12-09", status: "present",
        clock_in_at: "2026-12-09T04:30:00.000Z", clock_out_at: "2026-12-09T12:30:00.000Z", recorded_by: "boss" },
    });
  });

  it("clears times for leave, and refuses to overwrite a newer clock out", async () => {
    const seen = { clock_in_at: at("2026-12-01", "10:00"), clock_out_at: null };
    const input = { member_id: "priya", date: "2026-12-01", status: "leave" as const, seen };
    await saveAttendanceDay(ctx("founder"), input);
    expect(writes[0]).toMatchObject({ kind: "update", value: { status: "leave", clock_in_at: null } });
    expect(writes[0]!.filters).toContainEqual(["clock_out_at", null]);
    updateFinds = false;
    await expect(saveAttendanceDay(ctx("founder"), input)).rejects.toThrow("changed while you were editing");
  });

  it("is closed to members", async () => {
    await expect(
      saveAttendanceDay(ctx("member"), { member_id: "priya", date: "2026-12-09", status: "present", seen: null }),
    ).rejects.toThrow("access");
    expect(writes).toHaveLength(0);
  });
});

describe("member leave", () => {
  it("is saved for today without any Wi-Fi check, but not for a day already worked", async () => {
    await requestLeave(ctx("member"), { start_date: "2026-12-10", end_date: "2026-12-10", reason: "Sick leave" });
    expect(writes[0]).toMatchObject({ kind: "insert", value: { member_id: "priya", start_date: "2026-12-10" } });
    await expect(
      requestLeave(ctx("member"), { start_date: "2026-12-01", end_date: "2026-12-02", reason: "Sick leave" }),
    ).rejects.toThrow("clocked in on 2026-12-01");
  });
  it("can be cancelled only by its owner while pending", async () => {
    await expect(cancelMyLeave(ctx("member"), "l1")).rejects.toThrow("already reviewed");
    tables["workspace_leave_requests"]![0]!["member_id"] = "priya";
    await cancelMyLeave(ctx("member"), "l1");
    expect(api.rpc).toHaveBeenCalledExactlyOnceWith("workspace_delete_leave", { p_id: "l1" });
  });
});
