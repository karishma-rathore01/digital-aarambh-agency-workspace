import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PinContext } from "@/lib/founder-pin.server";

const api = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: api.from } }));
vi.mock("@/lib/founder-pin.server", () => ({
  assertFounderPinSession: vi.fn(),
  loadFounderPinStatus: vi.fn(),
}));
import { createItem, listItems } from "@/lib/workspace-mvp.server";

const ctx = {
  userId: "member",
  claims: {},
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: { role: "member" }, error: null }) }),
      }),
    }),
  },
} as unknown as PinContext;

type Row = Record<string, unknown>;
let tables: Record<string, Row[]>;
let inserted: Row[];
/** Applies the filters the server sends, so the test sees what a member would see. */
beforeEach(() => {
  inserted = [];
  tables = {
    clients: [
      { id: "lotus", business_name: "Lotus Resort", status: "active" },
      { id: "shree", business_name: "Shree Jewels", status: "paused" },
      { id: "old", business_name: "Old Client", status: "archived" },
    ],
    user_roles: [{ user_id: "member" }],
    profiles: [{ id: "member", full_name: "Priya", email: "p@example.com" }],
    workspace_tasks: [],
    workspace_task_assignees: [],
    // Not assigned to any client.
    workspace_client_assignees: [],
  };
  api.from.mockImplementation((table: string) => {
    let rows = tables[table] ?? [];
    const q = {
      select: () => q,
      order: () => q,
      eq: (key: string, value: unknown) => ((rows = rows.filter((r) => r[key] === value)), q),
      neq: (key: string, value: unknown) => ((rows = rows.filter((r) => r[key] !== value)), q),
      in: (key: string, values: unknown[]) => ((rows = rows.filter((r) => values.includes(r[key]))), q),
      delete: () => q,
      insert: (value: Row | Row[]) => {
        if (table === "workspace_tasks") inserted.push(value as Row);
        rows = [{ id: "new-task" }];
        return q;
      },
      single: async () => ({ data: rows[0] ?? null, error: null }),
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      then: (done: (value: unknown) => unknown) =>
        Promise.resolve({ data: rows, error: null }).then(done),
    };
    return q;
  });
});

describe("clients in Tasks", () => {
  it("offers every open client to a member with no assigned clients or tasks", async () => {
    const view = await listItems(ctx, "tasks");
    expect(view.clients.map((client) => client.name)).toEqual(["Lotus Resort", "Shree Jewels"]);
  });

  it("offers the same list once the member has tasks", async () => {
    tables["workspace_task_assignees"] = [{ task_id: "t1", member_id: "member" }];
    tables["workspace_tasks"] = [{ id: "t1", title: "Edit reel", status: "todo", client_id: "shree" }];
    const view = await listItems(ctx, "tasks");
    expect(view.items).toHaveLength(1);
    expect(view.clients.map((client) => client.name)).toEqual(["Lotus Resort", "Shree Jewels"]);
  });

  it("lets a member add a task for a client that is not assigned to them", async () => {
    await createItem(ctx, { module: "tasks", titles: ["Design poster"], client_ids: ["lotus", "shree"] });
    expect(inserted.map((task) => [task["client_id"], task["assignee_id"]])).toEqual([
      ["lotus", "member"],
      ["shree", "member"],
    ]);
  });

  it("refuses archived or unknown clients before saving anything", async () => {
    for (const client of ["old", "missing"])
      await expect(
        createItem(ctx, { module: "tasks", titles: ["Design poster"], client_ids: ["lotus", client] }),
      ).rejects.toThrow("no longer available");
    expect(inserted).toHaveLength(0);
  });
});
