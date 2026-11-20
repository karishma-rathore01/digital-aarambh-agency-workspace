import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listWorkspaceTeamWork,
  listWorkspaceUrgent,
  publishWorkspaceUrgent,
  resolveWorkspaceUrgent,
} from "@/lib/workspace-mvp.functions";
import { urgentCreateSchema } from "@/lib/workspace-mvp";
import { useWorkspaceRole } from "./workspace-role";

const readable = (value: string) => value.replaceAll("_", " ");

export function UrgentWork() {
  const role = useWorkspaceRole();
  const client = useQueryClient();
  const list = useServerFn(listWorkspaceUrgent);
  const publish = useServerFn(publishWorkspaceUrgent);
  const resolve = useServerFn(resolveWorkspaceUrgent);
  const [open, setOpen] = useState(false);
  const [validation, setValidation] = useState("");
  const key = ["workspace-mvp", "urgent", role];
  const query = useQuery({
    queryKey: key,
    queryFn: () => list(),
    enabled: role !== null,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const add = useMutation({
    mutationFn: publish,
    onSuccess: async () => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: key });
    },
  });
  const close = useMutation({
    mutationFn: resolve,
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setValidation("");
    const parsed = urgentCreateSchema.safeParse({
      title: data.get("title"),
      due_on: data.get("due_on") || undefined,
    });
    if (!parsed.success) {
      setValidation(parsed.error.issues[0]?.message ?? "Check the fields.");
      return;
    }
    add.mutate({ data: parsed.data });
  }
  return (
    <section
      className="space-y-4 rounded-2xl border border-primary/25 bg-primary/5 p-5 md:p-6"
      aria-label="Urgent work"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-primary">
          <AlertTriangle className="size-5" />
          Urgent work
        </h2>
        {role === "founder" && (
          <Button
            variant="outline"
            onClick={() => {
              setOpen(!open);
              setValidation("");
              add.reset();
            }}
          >
            {open ? "Cancel" : "Post for everyone"}
          </Button>
        )}
      </div>
      {role === "founder" && open && (
        <form
          onSubmit={submit}
          className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end"
        >
          <p className="text-sm text-muted-foreground sm:col-span-3">
            Everyone in the workspace will see this notice. Use a team-safe title.
          </p>
          <div className="space-y-1">
            <Label htmlFor="urgent-title">Urgent work title</Label>
            <Input id="urgent-title" name="title" maxLength={160} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="urgent-due">Due date</Label>
            <Input id="urgent-due" name="due_on" type="date" />
          </div>
          <Button type="submit" disabled={add.isPending}>
            Post urgent work
          </Button>
          {validation && (
            <p role="alert" className="text-sm text-destructive sm:col-span-3">
              {validation}
            </p>
          )}
        </form>
      )}
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading urgent work…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          Unable to load urgent work.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {(add.isError || close.isError) && (
        <p role="alert" className="text-sm text-destructive">
          Unable to update urgent work.
        </p>
      )}
      {query.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">No active urgent work for the team.</p>
      )}
      {query.data?.map((notice) => (
        <div
          key={notice.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3"
        >
          <div>
            <p className="font-semibold">{notice.title}</p>
            {notice.due_on && <p className="text-xs text-muted-foreground">Due {notice.due_on}</p>}
          </div>
          {role === "founder" && (
            <Button
              size="sm"
              variant="outline"
              disabled={close.isPending}
              onClick={() => close.mutate({ data: { id: notice.id } })}
            >
              Resolve
            </Button>
          )}
        </div>
      ))}
    </section>
  );
}

function CountChart({ title, bars }: { title: string; bars: Array<[string, number]> }) {
  const max = Math.max(1, ...bars.map(([, count]) => Number(count)));
  return (
    <figure className="min-w-0 space-y-2 rounded-lg border bg-card p-3">
      <figcaption className="text-sm font-semibold">{title}</figcaption>
      <dl className="space-y-2">
        {bars.map(([label, count], index) => (
          <div key={label}>
            <div className="flex justify-between gap-2 text-xs">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold">{count}</dd>
            </div>
            <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className={
                  index === 0
                    ? "h-full rounded-full bg-primary"
                    : "h-full rounded-full bg-foreground/65"
                }
                style={{ width: `${(100 * Number(count)) / max}%` }}
              />
            </div>
          </div>
        ))}
      </dl>
    </figure>
  );
}

export function TeamWorkDashboard() {
  const role = useWorkspaceRole();
  const list = useServerFn(listWorkspaceTeamWork);
  const query = useQuery({
    queryKey: ["workspace-mvp", "team-work"],
    queryFn: () => list(),
    enabled: role === "founder",
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  if (role !== "founder")
    return (
      <p role="alert" className="p-8 text-muted-foreground">
        This dashboard is Founder-only.
      </p>
    );
  return (
    <section
      className="space-y-4 rounded-2xl border bg-card p-5 shadow-card md:p-6"
      aria-label="Team Work Dashboard"
    >
      <div>
        <p className="eyebrow text-primary">Founder only</p>
        <h2 className="mt-2 text-2xl font-semibold">Team Work Dashboard</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Assigned work and upcoming commitments for every member.
        </p>
      </div>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading team work…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          Unable to load team work.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {query.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">No team members enabled yet.</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {query.data?.map((member) => (
          <article
            key={member.member_id}
            className="min-w-0 space-y-3 rounded-xl border bg-background p-4"
          >
            <h3 className="break-words text-lg font-semibold">{member.member_name}</h3>
            <dl className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
              {(
                [
                  ["Open tasks", member.open_tasks],
                  ["Overdue tasks", member.overdue_tasks],
                  ["Completed tasks", member.done_tasks],
                  ["Unpublished content", member.planned_content],
                  ["Upcoming shoots", member.upcoming_shoots],
                  ["Upcoming meetings", member.upcoming_meetings],
                ] as const
              ).map(([label, count]) => (
                <div key={label} className="rounded-lg bg-secondary/65 p-2">
                  <dt>{label}</dt>
                  <dd className="text-lg font-semibold text-foreground">{count}</dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-3 sm:grid-cols-2">
              <CountChart
                title="Assigned tasks · current status"
                bars={[
                  ["Completed", member.done_tasks],
                  ["Open, not overdue", Math.max(0, member.open_tasks - member.overdue_tasks)],
                  ["Overdue", member.overdue_tasks],
                ]}
              />
              <CountChart
                title="Private submissions · all time"
                bars={[
                  ["Pending review", member.pending_submissions],
                  ["Reviewed", member.reviewed_submissions],
                ]}
              />
            </div>
            {member.recent_work.length > 0 && (
              <ul className="divide-y">
                {member.recent_work.map((item, i) => (
                  <li key={i} className="break-words py-2 text-sm">
                    <span className="font-medium">{item.title}</span>
                    <p className="text-xs text-muted-foreground">
                      {item.kind} · {readable(item.status)}
                      {item.date && ` · ${item.date}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
