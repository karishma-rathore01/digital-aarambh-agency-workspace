import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PinContext } from "@/lib/founder-pin.server";

const api = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: api.from } }));
vi.mock("@/lib/founder-pin.server", () => ({
  assertFounderPinSession: vi.fn(),
  loadFounderPinStatus: vi.fn(),
}));
import { clientDetails, saveClientCounts } from "@/lib/workspace-mvp.server";
import { saveClientCountsSchema } from "@/lib/workspace-mvp";

const id = "5121e164-2684-49ce-974e-768ed191eecf";
const member = {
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

/** Small stand-in for the three tables, so counts are really added up. */
let recorded: Record<"graphics" | "shoots", { completed: number; total: number }>;
let row: Record<string, unknown> | null;
let columnsMissing: boolean;
let clientVisible: boolean;
beforeEach(() => {
  recorded = { graphics: { completed: 2, total: 4 }, shoots: { completed: 1, total: 3 } };
  row = { notes: "Founder note", info: "Shared" };
  columnsMissing = false;
  clientVisible = true;
  api.from.mockImplementation((table: string) => {
    if (table === "clients") {
      const q = {
        select: () => q,
        eq: () => q,
        neq: () => q,
        maybeSingle: async () => ({ data: clientVisible ? { id, status: "active" } : null, error: null }),
      };
      return q;
    }
    if (table === "workspace_client_notes")
      return {
        select: (columns: string) => ({
          eq: () => ({
            maybeSingle: async () =>
              columnsMissing && columns.includes("adjust")
                ? { data: null, error: { code: "42703" } }
                : { data: row, error: null },
          }),
        }),
        upsert: async (value: Record<string, unknown>) => {
          if (columnsMissing) return { error: { code: "PGRST204" } };
          row = { ...row, ...value };
          return { error: null };
        },
      };
    const counts = recorded[table === "workspace_content" ? "graphics" : "shoots"];
    let count = counts.total;
    const q = {
      select: () => q,
      eq: (_column: string, value: unknown) => {
        if (value === "completed") count = counts.completed;
        return q;
      },
      neq: () => q,
      in: () => {
        count = counts.completed;
        return q;
      },
      then: (done: (value: unknown) => unknown) => Promise.resolve({ count, error: null }).then(done),
    };
    return q;
  });
});
const edit = (kind: "graphics" | "shoots", counts: { completed: number; total: number } | null) =>
  saveClientCounts(member, { id, kind, counts });

describe("client counts", () => {
  it("saves an edited count, and new completed work still adds to it", async () => {
    expect(await edit("graphics", { completed: 10, total: 12 })).toEqual({
      completed: 10, total: 12, edited: true,
    });
    recorded.graphics = { completed: 3, total: 5 };
    const details = await clientDetails(member, id);
    expect(details.graphics).toEqual({ completed: 11, total: 13, edited: true });
    expect(details.shoots).toEqual({ completed: 1, total: 3, edited: false });
    expect(details.client.workspace_notes).toBe("Founder note");
  });

  it("edits each count separately and can go back to automatic", async () => {
    await edit("graphics", { completed: 10, total: 12 });
    await edit("shoots", { completed: 0, total: 0 });
    expect(await edit("graphics", null)).toEqual({ completed: 2, total: 4, edited: false });
    expect((await clientDetails(member, id)).shoots).toMatchObject({ completed: 0, total: 0 });
  });

  it("never shows a negative count after records are removed", async () => {
    await edit("shoots", { completed: 0, total: 1 });
    recorded.shoots = { completed: 0, total: 0 };
    expect((await clientDetails(member, id)).shoots).toMatchObject({ completed: 0, total: 0 });
  });

  it("refuses clients the member cannot open", async () => {
    clientVisible = false;
    await expect(edit("graphics", { completed: 1, total: 1 })).rejects.toThrow("unavailable");
  });

  it("still shows automatic counts before the SQL is run, and says what to run", async () => {
    columnsMissing = true;
    expect((await clientDetails(member, id)).graphics).toMatchObject({ completed: 2, total: 4 });
    await expect(edit("graphics", { completed: 5, total: 5 })).rejects.toThrow(
      "workspace-client-counts.sql",
    );
  });

  it("rejects impossible counts", () => {
    const valid = (completed: number, total: number) =>
      saveClientCountsSchema.safeParse({ id, kind: "shoots", counts: { completed, total } }).success;
    expect([valid(3, 2), valid(-1, 2), valid(1.5, 2), valid(2, 2)]).toEqual([false, false, false, true]);
  });
});
