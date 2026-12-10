import type { Item } from "./workspace-mvp";

export type AttentionKind = "overdue" | "today" | "upcoming";
export function taskInsights(items: Item[], today: string) {
  const pending = items.filter((item) => item.status !== "done");
  const done = items.length - pending.length;
  const dated = pending.filter((item) => Boolean(item.date));
  const overdue = dated.filter((item) => item.date! < today);
  const dueToday = dated.filter((item) => item.date === today);
  const upcoming = dated.filter((item) => item.date! > today);
  const queue = [...dated].sort(
    (a, b) => a.date!.localeCompare(b.date!) || a.title.localeCompare(b.title),
  );
  return {
    pending,
    done,
    overdue,
    dueToday,
    upcoming,
    queue,
    completion: items.length ? Math.round((100 * done) / items.length) : 0,
  };
}
export function attentionKind(date: string, today: string): AttentionKind {
  return date < today ? "overdue" : date === today ? "today" : "upcoming";
}
