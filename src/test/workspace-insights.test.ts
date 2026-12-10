import { describe, expect, it } from "vitest";
import { taskInsights, attentionKind } from "@/lib/workspace-insights";
import type { Item } from "@/lib/workspace-mvp";
describe("Live workspace priorities", () => {
  const items: Item[] = [
    { id: "1", title: "Shoot", status: "todo", date: "2026-12-12" },
    { id: "2", title: "Review", status: "in_progress", date: "2026-12-09" },
    { id: "3", title: "Publish", status: "done", date: "2026-12-08" },
    { id: "4", title: "Edit", status: "todo", date: "2026-12-10" },
    { id: "5", title: "Undated", status: "todo" },
  ];
  it("counts unique visible records and excludes completed work from deadlines", () => {
    const result = taskInsights(items, "2026-12-10");
    expect(result.pending.length).toBe(4);
    expect(result.done).toBe(1);
    expect(result.completion).toBe(20);
    expect(result.queue.map((i) => i.id)).toEqual(["2", "4", "1"]);
    expect(result.overdue.map((i) => i.id)).toEqual(["2"]);
    expect(result.dueToday.map((i) => i.id)).toEqual(["4"]);
    expect(result.upcoming.map((i) => i.id)).toEqual(["1"]);
  });
  it("handles empty data and changes deadline classification at midnight", () => {
    expect(taskInsights([], "2026-12-10").completion).toBe(0);
    expect(attentionKind("2026-12-10", "2026-12-10")).toBe("today");
    expect(attentionKind("2026-12-10", "2026-12-11")).toBe("overdue");
  });
});
