import { describe, expect, it, beforeEach, vi } from "vitest";
import type { PinContext } from "@/lib/founder-pin.server";
import { canUpdateStatus, createSchema, listSchema, monthBounds } from "@/lib/workspace-mvp";

const api = vi.hoisted(() => ({ from: vi.fn(), pin: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: api.from } }));
vi.mock("@/lib/founder-pin.server", () => ({ assertFounderPinSession: api.pin }));
import { listItems, updateItem } from "@/lib/workspace-mvp.server";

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

describe("workspace server authorization", () => {
  beforeEach(() => vi.resetAllMocks());

  it("does not access admin data for a member requesting Clients", async () => {
    await expect(listItems(ctx("member"), "clients")).rejects.toThrow("don't have access");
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
    api.from.mockReturnValue(q);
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
