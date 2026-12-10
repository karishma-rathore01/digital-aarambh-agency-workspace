import { CalendarDays, Clock3, Layers3, RefreshCw, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  indiaAttendanceDate,
  effectiveAttendanceStatus,
  type Module,
  type WorkspaceView,
} from "@/lib/workspace-mvp";
import { moduleMeta } from "./module-meta";

export function ModuleOverview({
  module,
  data,
  fetching,
  error,
  onRefresh,
  month,
}: {
  module: Module;
  data: WorkspaceView | undefined;
  fetching: boolean;
  error: boolean;
  onRefresh: () => void;
  month: string | undefined;
}) {
  const items = data?.items ?? [];
  const today = indiaAttendanceDate();
  const count = (fn: (item: WorkspaceView["items"][number]) => boolean) => items.filter(fn).length;
  const assigned = count((i) => Boolean(i.assignee_id || i.assignee_ids?.length));
  const metrics: Record<Module, Array<{ label: string; value: number; hint: string }>> = {
    clients: [
      { label: "Client portfolio", value: items.length, hint: "Visible clients" },
      {
        label: "Active clients",
        value: count((i) => i.status === "active"),
        hint: "Current relationships",
      },
      { label: "Assigned clients", value: assigned, hint: "With team ownership" },
    ],
    pipeline: [
      { label: "Priority clients", value: items.length, hint: "Sales register" },
      {
        label: "Follow-ups due",
        value: count(
          (i) => !!i.date && i.date <= today && !["won", "lost"].includes(i.status ?? ""),
        ),
        hint: "Today or earlier",
      },
      { label: "Assigned leads", value: assigned, hint: "With an owner" },
    ],
    tasks: [
      { label: "Task records", value: items.length, hint: "All visible assignments" },
      { label: "Assigned work", value: assigned, hint: "With a team owner" },
      {
        label: "Posted today",
        value: count((i) => !!i.posted_at && indiaAttendanceDate(new Date(i.posted_at)) === today),
        hint: "New task entries · IST",
      },
    ],
    calendar: [
      { label: "Content planned", value: items.length, hint: month ?? "Selected month" },
      {
        label: "In review",
        value: count((i) => i.status === "in_review"),
        hint: "Awaiting review",
      },
      {
        label: "Published",
        value: count((i) => i.status === "published"),
        hint: "Published this month",
      },
    ],
    shoots: [
      { label: "Production records", value: items.length, hint: "All visible shoots" },
      {
        label: "Upcoming shoots",
        value: count((i) => i.status === "scheduled" && !!i.date && i.date >= today),
        hint: "Today and future",
      },
      { label: "Assigned shoots", value: assigned, hint: "With production owner" },
    ],
    attendance: [
      { label: "Attendance entries", value: items.length, hint: month ?? "Selected month" },
      {
        label: "Present days",
        value: count((i) =>
          ["present", "late", "half_day"].includes(effectiveAttendanceStatus(i, today)),
        ),
        hint: "Recorded attendance",
      },
      {
        label: "Leave entries",
        value: count((i) => effectiveAttendanceStatus(i, today) === "leave"),
        hint: "Recorded or derived leave",
      },
    ],
    team: [
      { label: "Workspace accounts", value: items.length, hint: "Enabled access" },
      { label: "Team members", value: count((i) => i.status === "member"), hint: "Member role" },
      { label: "Founders", value: count((i) => i.status === "founder"), hint: "Founder role" },
    ],
    "team-work": [],
  };
  const icons = [moduleMeta[module].icon, Clock3, UsersRound];
  return (
    <section aria-label={`${moduleMeta[module].label} summary`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <span
            className={
              error ? "size-2 rounded-full bg-destructive" : "size-2 rounded-full bg-success"
            }
          />
          {error
            ? "Data unavailable"
            : fetching
              ? "Refreshing records…"
              : "Live workspace · auto-refresh"}
        </p>
        <Button variant="outline" size="sm" disabled={fetching} onClick={onRefresh}>
          <RefreshCw className={fetching ? "size-4 animate-spin" : "size-4"} /> Refresh
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {metrics[module].map((metric, i) => {
          const Icon = icons[i] ?? Layers3;
          return (
            <article key={metric.label} className="module-metric">
              <span className="workspace-icon">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">{metric.label}</p>
                <p className="my-1 text-3xl font-semibold tabular-nums">
                  {error ? "—" : data ? metric.value : "…"}
                </p>
                <p className="text-xs text-muted-foreground">{metric.hint}</p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
export function RecordDates({
  posted,
  due,
}: {
  posted?: string | null | undefined;
  due?: string | null | undefined;
}) {
  const date = posted
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      }).format(new Date(posted))
    : "Unavailable";
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1">
        <CalendarDays className="size-3.5" /> Posted {date}
      </span>
      {due && (
        <span className="flex items-center gap-1">
          <Clock3 className="size-3.5" /> Due {due}
        </span>
      )}
    </div>
  );
}
