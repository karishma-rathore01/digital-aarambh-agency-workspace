import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ChevronLeft, ChevronRight, Pin, PinOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listWorkspaceTeamWork,
  listWorkspaceUrgent,
  pinWorkspaceUrgent,
  publishWorkspaceUrgent,
  resolveWorkspaceUrgent,
} from "@/lib/workspace-mvp.functions";
import { urgentCreateSchema, type TeamWork } from "@/lib/workspace-mvp";
import { useWorkspaceRole } from "./workspace-role";
import { DeleteRecordButton } from "./delete-record-button";

export function UrgentWork() {
  const role = useWorkspaceRole();
  const client = useQueryClient();
  const list = useServerFn(listWorkspaceUrgent);
  const publish = useServerFn(publishWorkspaceUrgent);
  const resolve = useServerFn(resolveWorkspaceUrgent);
  const pin = useServerFn(pinWorkspaceUrgent);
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
  const togglePin = useMutation({ mutationFn: pin, onSuccess: () => client.invalidateQueries({ queryKey: key }) });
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
      {(add.isError || close.isError || togglePin.isError) && (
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
            <p className="flex items-center gap-2 font-semibold">{notice.is_pinned && <Pin className="size-4 text-primary" />} {notice.title}</p>
            {notice.due_on && <p className="text-xs text-muted-foreground">Due {notice.due_on}</p>}
          </div>
          {role === "founder" && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={notice.is_pinned ? "secondary" : "outline"}
                disabled={togglePin.isPending}
                onClick={() => togglePin.mutate({ data: { id: notice.id, pinned: !notice.is_pinned } })}>
                {notice.is_pinned ? <PinOff className="mr-1 size-3" /> : <Pin className="mr-1 size-3" />}
                {notice.is_pinned ? "Unpin" : "Pin"}
              </Button>
              <Button size="sm" variant="outline" disabled={close.isPending}
                onClick={() => close.mutate({ data: { id: notice.id } })}>Resolve</Button>
              <DeleteRecordButton module="urgent" id={notice.id} name={notice.title} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const indiaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function WeeklyGraph({ points }: { points: Array<{ date: string; count: number }> }) {
  const max = Math.max(1, ...points.map((point) => Number(point.count)));
  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-semibold">Tasks completed by day</figcaption>
      <ul
        className="grid grid-cols-7 gap-1 text-center text-xs"
        aria-label="Daily completed task counts"
      >
        {points.map(({ date, count }) => (
          <li key={date} className="space-y-1">
            <span className="font-semibold">{count}</span>
            <div
              className="mx-auto flex h-12 max-w-7 items-end overflow-hidden rounded-sm bg-secondary"
              aria-hidden="true"
            >
              <div
                className="w-full rounded-sm bg-primary"
                style={{ height: `${(100 * Number(count)) / max}%` }}
              />
            </div>
            <span className="text-muted-foreground">{weekday.format(new Date(date))}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

type Work = TeamWork["pending_work"];
function PendingList({ items }: { items: Work }) {
  const today = indiaDay.format(new Date());
  return (
    <ul className="divide-y">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 py-2 text-sm"
        >
          <span className="break-words font-medium">{item.title}</span>
          <span className="text-xs text-muted-foreground">
            {item.status === "in_progress" ? "In progress" : "Pending"}
            {" · "}
            {item.date ? `${item.date < today ? "Overdue" : "Due"} ${item.date}` : "No due date"}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TeamWorkDashboard() {
  const role = useWorkspaceRole();
  const list = useServerFn(listWorkspaceTeamWork);
  const [weeksAgo, setWeeksAgo] = useState(0);
  const query = useQuery({
    queryKey: ["workspace-mvp", "team-work", weeksAgo],
    queryFn: () => list({ data: { weeksAgo } }),
    enabled: role === "founder",
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const points = query.data?.[0]?.completed_by_day;
  const start = points?.[0]?.date;
  const end = points?.at(-1)?.date;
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow text-primary">Founder only</p>
          <h2 className="mt-2 text-2xl font-semibold">Team Work Dashboard</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pending assignments and weekly task completions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous week"
            disabled={weeksAgo >= 12}
            onClick={() => setWeeksAgo((n) => n + 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-24 text-center text-sm">
            {start && end
              ? `${shortDate.format(new Date(start))} – ${shortDate.format(new Date(end))}`
              : "Week"}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next week"
            disabled={weeksAgo === 0}
            onClick={() => setWeeksAgo((n) => n - 1)}
          >
            <ChevronRight />
          </Button>
        </div>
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
            className="min-w-0 space-y-4 rounded-xl border bg-background p-4"
          >
            <h3 className="break-words text-lg font-semibold">{member.member_name}</h3>
            <WeeklyGraph points={member.completed_by_day} />
            <div className="border-t pt-3">
              <h4 className="text-sm font-semibold">
                Pending assignments · {member.pending_work.length}
              </h4>
              {member.pending_work.length === 0 && (
                <p className="mt-1 text-sm text-muted-foreground">Nothing pending.</p>
              )}
              <PendingList items={member.pending_work.slice(0, 3)} />
              {member.pending_work.length > 3 && (
                <details className="text-sm">
                  <summary className="cursor-pointer py-1 text-primary">
                    Show {member.pending_work.length - 3} more
                  </summary>
                  <PendingList items={member.pending_work.slice(3)} />
                </details>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
