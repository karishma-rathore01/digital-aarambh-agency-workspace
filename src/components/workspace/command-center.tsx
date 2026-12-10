import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ListTodo,
  RefreshCw,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { listWorkspace } from "@/lib/workspace-mvp.functions";
import { indiaAttendanceDate, type Module } from "@/lib/workspace-mvp";
import { attentionKind, taskInsights } from "@/lib/workspace-insights";
import { useWorkspaceRole } from "./workspace-role";

function useOverviewModule(module: Module, month?: string) {
  const role = useWorkspaceRole();
  const { user } = getRouteApi("/_authenticated").useRouteContext();
  const list = useServerFn(listWorkspace);
  return useQuery({
    queryKey: ["workspace-mvp", role, module, month, user.id],
    queryFn: () => list({ data: { module, month } }),
    enabled: role !== null,
    refetchInterval: 60_000,
    retry: false,
  });
}

export function CommandCenter() {
  const role = useWorkspaceRole();
  const cache = useQueryClient();
  const [today, setToday] = useState(indiaAttendanceDate);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(indiaAttendanceDate()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const clients = useOverviewModule("clients");
  const tasks = useOverviewModule("tasks");
  const content = useOverviewModule("calendar", today.slice(0, 7));
  const shoots = useOverviewModule("shoots");
  const sales = useOverviewModule("pipeline");
  const insights = taskInsights(tasks.data?.items ?? [], today);
  const queries = [clients, tasks, content, shoots, sales];
  const fetching = queries.some((q) => q.isFetching);
  const failed = queries.some((q) => q.isError);
  const lastUpdated = Math.max(...queries.map((q) => q.dataUpdatedAt));
  const cards = [
    {
      label: "Active clients",
      count: clients.data?.items.filter((i) => i.status === "active").length,
      icon: Building2,
      module: "clients" as const,
      hint: "Client directory",
      error: clients.isError,
    },
    {
      label: "Task records",
      count: tasks.data?.items.length,
      icon: ListTodo,
      module: "tasks" as const,
      hint: "All visible assignments",
      error: tasks.isError,
    },
    {
      label: "Content this month",
      count: content.data?.items.length,
      icon: CalendarDays,
      module: "calendar" as const,
      hint: "All content statuses",
      error: content.isError,
    },
    {
      label: "Upcoming shoots",
      count: shoots.data?.items.filter((i) => i.status === "scheduled" && i.date && i.date >= today)
        .length,
      icon: Video,
      module: "shoots" as const,
      hint: "Scheduled production",
      error: shoots.isError,
    },
  ];
  return (
    <section className="space-y-4" aria-label="Live workspace insights">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span
            className={failed ? "size-2 rounded-full bg-warning" : "size-2 rounded-full bg-success"}
          />
          {failed
            ? "Some data could not load"
            : fetching
              ? "Syncing workspace…"
              : "Auto-refresh every minute"}
          {lastUpdated > 0 && (
            <span className="hidden sm:inline">
              ·{" "}
              {new Intl.DateTimeFormat("en-IN", {
                hour: "numeric",
                minute: "2-digit",
                timeZone: "Asia/Kolkata",
              }).format(lastUpdated)}{" "}
              IST
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={fetching}
          onClick={() => void cache.invalidateQueries({ queryKey: ["workspace-mvp", role] })}
        >
          <RefreshCw className={fetching ? "size-3.5 animate-spin" : "size-3.5"} /> Refresh
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.module}
            to="/ops/$module"
            params={{ module: card.module }}
            className="workspace-metric group"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="workspace-icon">
                <card.icon className="size-4" />
              </span>
              <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-primary" />
            </div>
            <p className="mt-4 text-xs font-semibold text-muted-foreground sm:text-sm">
              {card.label}
            </p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
              {card.error ? "—" : (card.count ?? "…")}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {card.error ? "Unavailable · open to retry" : card.hint}
            </p>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="workspace-panel min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="eyebrow text-primary">Priority queue</p>
              <h2 className="mt-1 text-xl font-semibold">Needs attention</h2>
            </div>
            <Link
              to="/ops/$module"
              params={{ module: "tasks" }}
              className="flex items-center gap-1 text-xs font-semibold text-primary"
            >
              All tasks <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          {tasks.isError ? (
            <p role="alert" className="mt-5 text-sm text-destructive">
              Could not load deadline data. Refresh to try again.
            </p>
          ) : !tasks.data ? (
            <p className="mt-5 text-sm text-muted-foreground">Loading priorities…</p>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
                <span className="rounded-md bg-destructive/10 px-2.5 py-1.5 text-destructive">
                  {insights.overdue.length} overdue
                </span>
                <span className="rounded-md bg-primary-soft px-2.5 py-1.5 text-primary">
                  {insights.dueToday.length} due today
                </span>
                <span className="rounded-md bg-muted px-2.5 py-1.5 text-muted-foreground">
                  {insights.upcoming.length} upcoming
                </span>
              </div>
              {insights.queue.length ? (
                <ul className="mt-3 divide-y">
                  {insights.queue.slice(0, 5).map((item) => {
                    const kind = attentionKind(item.date!, today);
                    return (
                      <li key={item.id} className="flex items-center gap-3 py-3">
                        <Clock3
                          className={
                            kind === "overdue"
                              ? "size-4 shrink-0 text-destructive"
                              : "size-4 shrink-0 text-muted-foreground"
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium" title={item.title}>
                            {item.title}
                          </p>
                          <p className="text-xs text-muted-foreground">{item.date}</p>
                        </div>
                        <span
                          className={
                            kind === "overdue"
                              ? "text-xs font-medium text-destructive"
                              : "text-xs font-medium text-muted-foreground"
                          }
                        >
                          {kind === "overdue" ? "Overdue" : kind === "today" ? "Today" : "Upcoming"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-5 flex items-center gap-2 rounded-lg bg-muted p-4 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 text-success" /> No pending tasks with deadlines.
                </div>
              )}
            </>
          )}
        </div>
        <div className="workspace-panel flex flex-col">
          <p className="eyebrow text-primary">Historical delivery</p>
          <h2 className="mt-1 text-xl font-semibold">Previous completion records</h2>
          {tasks.data && !tasks.isError ? (
            <>
              <div className="my-5 flex items-center gap-5">
                <div
                  className="workspace-ring"
                  style={{
                    background: `conic-gradient(var(--primary) ${insights.completion}%, var(--muted) 0)`,
                  }}
                  role="img"
                  aria-label={`${insights.completion}% complete`}
                >
                  <div>
                    <strong>{insights.completion}%</strong>
                    <span>Complete</span>
                  </div>
                </div>
                <div className="space-y-3 text-sm">
                  <p>
                    <strong className="text-lg tabular-nums">{insights.done}</strong>
                    <br />
                    Completed
                  </p>
                  <p className="text-muted-foreground">
                    <strong className="text-lg tabular-nums text-foreground">
                      {insights.pending.length}
                    </strong>
                    <br />
                    Other records
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {tasks.data.items.length
                  ? "Historical status values are retained; the task register now uses briefs instead of a status workflow."
                  : "No tasks have been recorded yet."}
              </p>
            </>
          ) : (
            <p className="my-5 text-sm text-muted-foreground">
              {tasks.isError ? "Task data unavailable." : "Loading completion data…"}
            </p>
          )}
          <Link
            className="mt-auto pt-4 text-sm font-semibold text-primary"
            to="/ops/$module"
            params={{ module: role === "founder" ? "team-work" : "tasks" }}
          >
            {role === "founder" ? "Open team analytics" : "Open my tasks"}{" "}
            <ArrowUpRight className="inline size-4" />
          </Link>
        </div>
      </div>
      <div className="workspace-panel">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="eyebrow text-primary">Workflow automation</p>
            <h2 className="mt-1 text-xl font-semibold">Action required</h2>
          </div>
          <span className="rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground">
            Auto-calculated
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Link className="workspace-quick group" to="/ops/$module" params={{ module: "pipeline" }}>
            <span className="workspace-icon">
              <Clock3 className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Sales follow-ups due</p>
              <p className="mt-1 text-xs text-muted-foreground">Open leads due today or earlier</p>
            </div>
            <strong className="text-xl tabular-nums">
              {sales.isError
                ? "—"
                : (sales.data?.items.filter(
                    (item) =>
                      item.date &&
                      item.date <= today &&
                      !["won", "lost"].includes(item.status ?? ""),
                  ).length ?? "…")}
            </strong>
          </Link>
          <Link className="workspace-quick group" to="/ops/$module" params={{ module: "calendar" }}>
            <span className="workspace-icon">
              <CalendarDays className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Content in review</p>
              <p className="mt-1 text-xs text-muted-foreground">Awaiting approval this month</p>
            </div>
            <strong className="text-xl tabular-nums">
              {content.isError
                ? "—"
                : (content.data?.items.filter((item) => item.status === "in_review").length ?? "…")}
            </strong>
          </Link>
        </div>
      </div>
    </section>
  );
}
