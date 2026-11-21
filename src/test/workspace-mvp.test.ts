import { describe, expect, it, beforeEach, vi } from "vitest";
import { withOfficeNetwork } from "@/lib/office-network.server";
import type { PinContext } from "@/lib/founder-pin.server";
import {
  attendanceTimeEditSchema,
  canUpdateStatus,
  createSchema,
  deleteWorkspaceRecordSchema,
  listSchema,
  monthBounds,
  moduleSchema,
  updateSchema,
  resolveAttendanceTimes,
} from "@/lib/workspace-mvp";

const api = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), pin: vi.fn(), pinStatus: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: api.from, rpc: api.rpc },
}));
vi.mock("@/lib/founder-pin.server", () => ({
  assertFounderPinSession: api.pin,
  loadFounderPinStatus: api.pinStatus,
}));
import {
  assignItem,
  correctAttendanceTimes,
  deleteWorkspaceRecord,
  createPrivateSubmission,
  listPrivateSubmissions,
  reviewPrivateSubmission,
  createItem,
  listItems,
  listTeamWork,
  officeClock,
  officeNetworkSetup,
  saveClientNotes,
  listUrgentNotices,
  publishUrgentNotice,
  updateItem,
} from "@/lib/workspace-mvp.server";

const ctx = (role?: string) =>
  ({
    userId: "my-account",
    supabase: {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: role ? { role } : null, error: null }),
          }),
        }),
      }),
    },
  }) as unknown as PinContext;

describe("workspace input rules", () => {
  it("requires a business name and rejects a script URL and invalid email", () => {
    const base = {
      module: "clients",
      business_name: "Example Studio",
      category: "Interior Design",
    };
    expect(createSchema.safeParse(base).success).toBe(true);
    expect(createSchema.safeParse({ ...base, business_name: " " }).success).toBe(false);
    expect(createSchema.safeParse({ ...base, website_url: "javascript:alert(1)" }).success).toBe(
      false,
    );
    expect(createSchema.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
    expect(createSchema.safeParse({ ...base, client_information: "Initial client brief" }).success).toBe(true);
    expect(createSchema.safeParse({ ...base, client_information: "x".repeat(4001) }).success).toBe(false);
  });

  it("retires Meetings without changing the Shoots module", () => {
    expect(moduleSchema.safeParse("meetings").success).toBe(false);
    expect(moduleSchema.safeParse("shoots").success).toBe(true);
    expect(
      createSchema.safeParse({
        module: "meetings",
        title: "Old module",
        scheduled_on: "2026-11-20",
      }).success,
    ).toBe(false);
    expect(
      updateSchema.safeParse({
        module: "meetings",
        id: "9b922878-f8bf-4d82-80c9-dc40d2038bde",
        status: "completed",
      }).success,
    ).toBe(false);
  });

  it("validates dates and handles the December to January boundary", () => {
    expect(listSchema.safeParse({ module: "calendar", month: "2026-13" }).success).toBe(false);
    expect(monthBounds("2026-12")).toEqual(["2026-12-01", "2027-01-01"]);
  });

  it("keeps approvals and publishing Founder-only", () => {
    const input = { module: "calendar", id: "item", status: "approved" } as const;
    expect(canUpdateStatus("member", input)).toBe(false);
    expect(canUpdateStatus("founder", input)).toBe(true);
  });
});

describe("attendance time corrections", () => {
  const id = "9b922878-f8bf-4d82-80c9-dc40d2038bde";
  const record = {
    work_date: "2026-11-20",
    clock_in_at: "2026-11-20T03:30:00.123Z",
    clock_out_at: null,
  };
  beforeEach(() => vi.resetAllMocks());

  it("interprets entered times in IST, rejects backwards times and preserves unchanged precision", () => {
    expect(attendanceTimeEditSchema.safeParse({ id, clockIn: "24:15" }).success).toBe(false);
    expect(resolveAttendanceTimes(record, { id, clockIn: "09:00", clockOut: "18:03:12" })).toEqual({
      clock_in_at: record.clock_in_at,
      clock_out_at: "2026-11-20T12:33:12.000Z",
    });
    expect(() => resolveAttendanceTimes(record, { id, clockOut: "08:59" })).toThrow("at or after");
  });

  it("does not allow members or an unverified Founder to edit attendance", async () => {
    await expect(correctAttendanceTimes(ctx("member"), { id, clockOut: "18:00" })).rejects.toThrow(
      "don't have access",
    );
    api.pin.mockRejectedValueOnce(new Error("PIN required"));
    await expect(correctAttendanceTimes(ctx("founder"), { id, clockOut: "18:00" })).rejects.toThrow(
      "PIN required",
    );
    expect(api.from).not.toHaveBeenCalled();
  });

  it("lets a verified Founder save a correction, conditional on the saved timestamps not changing", async () => {
    const q = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      maybeSingle: vi
        .fn()
        .mockResolvedValueOnce({ data: record, error: null })
        .mockResolvedValueOnce({ data: { id }, error: null }),
    };
    api.from.mockReturnValue(q);
    await correctAttendanceTimes(ctx("founder"), { id, clockOut: "18:00" });
    expect(api.pin).toHaveBeenCalled();
    expect(q.update).toHaveBeenCalledWith(
      expect.objectContaining({
        recorded_by: "my-account",
        clock_in_at: record.clock_in_at,
        clock_out_at: "2026-11-20T12:30:00.000Z",
      }),
    );
    expect(q.eq).toHaveBeenCalledWith("clock_in_at", record.clock_in_at);
    expect(q.is).toHaveBeenCalledWith("clock_out_at", null);
  });
});

describe("workspace server authorization", () => {
  beforeEach(() => vi.resetAllMocks());

  it("does not access admin data for a member requesting Team access", async () => {
    await expect(listItems(ctx("member"), "team")).rejects.toThrow("don't have access");
    expect(api.from).not.toHaveBeenCalled();
  });

  it("refuses an authenticated account without a workspace role", async () => {
    await expect(listItems(ctx(), "tasks")).rejects.toThrow("don't have access");
    expect(api.from).not.toHaveBeenCalled();
  });

  it("checks the PIN before reading Founder-only data", async () => {
    api.pin.mockRejectedValueOnce(new Error("PIN required"));
    await expect(listItems(ctx("founder"), "clients")).rejects.toThrow("PIN required");
    expect(api.from).not.toHaveBeenCalled();
  });

  it("filters a member's task list to their own account without a PIN", async () => {
    const q = { select: vi.fn(), eq: vi.fn(), order: vi.fn() };
    q.select.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.order.mockReturnValueOnce(q).mockResolvedValueOnce({ data: [], error: null });
    const clientQuery = { select: vi.fn(), eq: vi.fn(), neq: vi.fn(), order: vi.fn() };
    clientQuery.select.mockReturnValue(clientQuery);
    clientQuery.eq.mockReturnValue(clientQuery);
    clientQuery.neq.mockReturnValue(clientQuery);
    clientQuery.order.mockResolvedValue({ data: [], error: null });
    api.from.mockReturnValueOnce(q).mockReturnValueOnce(clientQuery);
    expect(await listItems(ctx("member"), "tasks")).toMatchObject({ role: "member", items: [] });
    expect(api.pin).not.toHaveBeenCalled();
    expect(q.eq).toHaveBeenCalledWith("assignee_id", "my-account");
  });

  it("updates member tasks only when assigned to the signed-in account", async () => {
    const q = { update: vi.fn(), eq: vi.fn(), select: vi.fn(), maybeSingle: vi.fn() };
    q.update.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.select.mockReturnValue(q);
    q.maybeSingle.mockResolvedValue({ data: null, error: null });
    api.from.mockReturnValue(q);
    await expect(
      updateItem(ctx("member"), { module: "tasks", id: "elsewhere", status: "done" }),
    ).rejects.toThrow("unavailable");
    expect(q.eq.mock.calls).toEqual([
      ["id", "elsewhere"],
      ["assignee_id", "my-account"],
    ]);
  });
});

describe("team operations permissions", () => {
  beforeEach(() => vi.resetAllMocks());

  function readQuery(rows: unknown[] = []) {
    const q = { select: vi.fn(), eq: vi.fn(), neq: vi.fn(), order: vi.fn() };
    q.select.mockReturnValue(q);
    q.eq.mockReturnValue(q);
    q.neq.mockReturnValue(q);
    q.order.mockReturnValueOnce(q).mockResolvedValue({ data: rows, error: null });
    Object.assign(q, {
      then: (done: (value: unknown) => void) =>
        Promise.resolve({ data: rows, error: null }).then(done),
    });
    return q;
  }

  it("shares the client directory while keeping sales rows assigned", async () => {
    const clients = readQuery();
    const pipeline = readQuery();
    api.from.mockReturnValueOnce(clients).mockReturnValueOnce(pipeline);
    expect(await listItems(ctx("member"), "clients")).toMatchObject({ role: "member", items: [] });
    expect(clients.eq).not.toHaveBeenCalled();
    expect(clients.neq).toHaveBeenCalledWith("status", "archived");
    await listItems(ctx("member"), "pipeline");
    expect(pipeline.eq).toHaveBeenCalledWith("assignee_id", "my-account");
    expect(api.pin).not.toHaveBeenCalled();
  });

  it("rejects member access to the founder attendance snapshot and editing client notes", async () => {
    await expect(listItems(ctx("member"), "attendance", undefined, true)).rejects.toThrow(
      "don't have access",
    );
    await expect(officeNetworkSetup(ctx("member"), true)).rejects.toThrow("don't have access");
    await expect(saveClientNotes(ctx("member"), "other", "not allowed")).rejects.toThrow(
      "don't have access",
    );
    expect(api.from).not.toHaveBeenCalled();
  });

  it("returns only diagnostic metadata after the Founder PIN check and does not enroll", async () => {
    api.pinStatus.mockResolvedValueOnce({ role: "founder", verified: false });
    await expect(officeNetworkSetup(ctx("founder"), false)).rejects.toThrow(
      "PIN verification required",
    );
    expect(api.from).not.toHaveBeenCalled();
    api.pinStatus.mockResolvedValueOnce({ role: "founder", verified: true });
    const q = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { public_ip: "192.0.2.4" }, error: null }),
    };
    api.from.mockReturnValue(q);
    const request = new Request("https://example.com", {
      headers: { "cf-connecting-ip": "192.0.2.3" },
    });
    const result = await withOfficeNetwork(request, () =>
      officeNetworkSetup(ctx("founder"), false),
    );
    expect(result).toEqual({
      network: "off_network",
      canEnroll: false,
      diagnostic: { code: "NET-PROOF-REQUIRED" },
    });
    expect(api.from).toHaveBeenCalledExactlyOnceWith("workspace_office_network");
  });

  it("does not write attendance off-network and reads only the current member's record", async () => {
    const q = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    api.from.mockReturnValue(q);
    expect(await officeClock(ctx("member"), "out")).toMatchObject({ today: null });
    expect(api.rpc).not.toHaveBeenCalled();
    expect(q.eq).toHaveBeenCalledWith("member_id", "my-account");
  });

  it("rejects direct edge headers without a signed, session-bound Worker proof", async () => {
    const q = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { public_ip: "192.0.2.3" }, error: null }),
    };
    api.from.mockReturnValue(q);
    const request = new Request("https://example.com", {
      headers: { "cf-connecting-ip": "192.0.2.3" },
    });
    Object.assign(request, { cf: { colo: "BOM" } });
    const result = await withOfficeNetwork(request, () => officeClock(ctx("member"), "in"));
    expect(api.rpc).not.toHaveBeenCalled();
    expect(result.network).toBe("off_network");
  });

  it("keeps attendance history scoped to the member", async () => {
    const query = readQuery();
    api.from.mockReturnValue(query);
    expect(await listItems(ctx("member"), "attendance")).toMatchObject({
      role: "member",
      items: [],
    });
    expect(query.eq).toHaveBeenCalledWith("member_id", "my-account");
  });

  it("does not let members record attendance, reassign leads, or open the full dashboard", async () => {
    await expect(
      createItem(ctx("member"), {
        module: "attendance",
        member_id: "my-account",
        work_date: "2026-11-18",
        status: "present",
      }),
    ).rejects.toThrow("Only a Founder");
    await expect(
      assignItem(ctx("member"), { module: "pipeline", id: "lead", assignee_id: "someone-else" }),
    ).rejects.toThrow("don't have access");
    await expect(listTeamWork(ctx("member"), 0)).rejects.toThrow("don't have access");
    expect(api.from).not.toHaveBeenCalled();
  });

  it("does not trust the assignee from a member's new lead request", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    api.from.mockReturnValue({ insert });
    await createItem(ctx("member"), {
      module: "pipeline",
      title: "Inbound lead",
      assignee_id: "someone-else",
    });
    expect(insert).toHaveBeenCalledWith({ title: "Inbound lead", assignee_id: "my-account" });
  });

  it("saves new client notes as shared information, never Founder-only notes", async () => {
    const clientId = "9b922878-f8bf-4d82-80c9-dc40d2038bde";
    const created = { id: clientId };
    const clientInsert = vi.fn().mockReturnValue({
      select: () => ({ single: async () => ({ data: created, error: null }) }),
    });
    const infoInsert = vi.fn().mockResolvedValue({ error: null });
    api.from.mockImplementation((table: string) =>
      table === "clients" ? { insert: clientInsert } : { insert: infoInsert },
    );
    await createItem(ctx("member"), {
      module: "clients",
      business_name: "Example Studio",
      category: "Other",
      client_information: "Prefers morning shoots",
    });
    expect(clientInsert).toHaveBeenCalledWith({
      business_name: "Example Studio", category: "Other", assignee_id: "my-account",
    });
    expect(infoInsert).toHaveBeenCalledWith({
      client_id: clientId, info: "Prefers morning shoots",
    });
  });

  it("background dashboard refresh does not extend the Founder's PIN session", async () => {
    api.pinStatus.mockResolvedValue({ role: "founder", verified: false });
    await expect(listTeamWork(ctx("founder"), 0)).rejects.toThrow("PIN verification required");
    expect(api.pinStatus).toHaveBeenCalled();
    expect(api.pin).not.toHaveBeenCalled();
    expect(api.from).not.toHaveBeenCalled();
  });

  it("allows a member to read active urgent work but not post it", async () => {
    const query = readQuery([{ id: "notice", title: "Team notice", due_on: null }]);
    api.from.mockReturnValue(query);
    expect(await listUrgentNotices(ctx("member"))).toHaveLength(1);
    expect(query.eq).toHaveBeenCalledWith("status", "active");
    await expect(publishUrgentNotice(ctx("member"), { title: "Not allowed" })).rejects.toThrow(
      "don't have access",
    );
    expect(api.from).toHaveBeenCalledTimes(1);
    expect(api.pin).not.toHaveBeenCalled();
  });
});

describe("Founder-only submissions", () => {
  beforeEach(() => vi.resetAllMocks());

  it("blocks members and a Founder without PIN from listing private submissions", async () => {
    await expect(listPrivateSubmissions(ctx("member"), { page: 0, filter: "all" })).rejects.toThrow(
      "don't have access",
    );
    api.pinStatus.mockResolvedValue({ role: "founder", verified: false });
    await expect(
      listPrivateSubmissions(ctx("founder"), { page: 0, filter: "all" }),
    ).rejects.toThrow("PIN verification required");
    expect(api.from).not.toHaveBeenCalled();
  });

  it("uses the authenticated member ID and does not return the saved submission", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    api.from.mockReturnValue({ insert });
    const input = {
      category: "client" as const,
      title: "Private",
      details: "A private note",
      member_id: "another-user",
    };
    expect(await createPrivateSubmission(ctx("member"), input)).toBeUndefined();
    expect(insert).toHaveBeenCalledWith({
      category: "client",
      title: "Private",
      details: "A private note",
      member_id: "my-account",
    });
  });

  it("allows a verified Founder to open the inbox and members cannot mark it reviewed", async () => {
    const q = { select: vi.fn(), is: vi.fn(), order: vi.fn(), range: vi.fn() };
    q.select.mockReturnValue(q);
    q.is.mockReturnValue(q);
    q.order.mockReturnValue(q);
    q.range.mockResolvedValue({ data: [], error: null });
    api.pinStatus.mockResolvedValue({ role: "founder", verified: true });
    api.from.mockReturnValue(q);
    expect(await listPrivateSubmissions(ctx("founder"), { page: 1, filter: "pending" })).toEqual({
      entries: [],
      hasNext: false,
    });
    expect(q.is).toHaveBeenCalledWith("reviewed_at", null);
    expect(q.range).toHaveBeenCalledWith(20, 40);
    await expect(reviewPrivateSubmission(ctx("member"), "some-id")).rejects.toThrow(
      "don't have access",
    );
    expect(api.from).toHaveBeenCalledTimes(1);
  });
});

describe("Founder-only record deletion", () => {
  const id = "9b922878-f8bf-4d82-80c9-dc40d2038bde";
  beforeEach(() => vi.resetAllMocks());

  it("accepts only the enabled modules and a single record UUID", () => {
    expect(deleteWorkspaceRecordSchema.safeParse({ module: "clients", id }).success).toBe(false);
    expect(deleteWorkspaceRecordSchema.safeParse({ module: "pipeline", id: [id] }).success).toBe(
      false,
    );
    expect(deleteWorkspaceRecordSchema.safeParse({ module: "attendance", id }).success).toBe(true);
  });

  it("rejects member requests and Founders without PIN before contacting the table", async () => {
    await expect(deleteWorkspaceRecord(ctx("member"), { module: "pipeline", id })).rejects.toThrow(
      "don't have access",
    );
    api.pin.mockRejectedValueOnce(new Error("PIN required"));
    await expect(
      deleteWorkspaceRecord(ctx("founder"), { module: "attendance", id }),
    ).rejects.toThrow("PIN required");
    expect(api.from).not.toHaveBeenCalled();
  });

  it.each([
    ["pipeline", "workspace_leads"],
    ["attendance", "workspace_attendance"],
  ] as const)("deletes one %s record by ID for a verified Founder", async (module, table) => {
    const query = {
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id }, error: null }),
    };
    api.from.mockReturnValue(query);
    await deleteWorkspaceRecord(ctx("founder"), { module, id });
    expect(api.pin).toHaveBeenCalled();
    expect(api.from).toHaveBeenCalledExactlyOnceWith(table);
    expect(query.eq).toHaveBeenCalledExactlyOnceWith("id", id);
    expect(query.delete).toHaveBeenCalledOnce();
  });
});
