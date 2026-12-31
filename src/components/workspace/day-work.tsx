import type { listFounderAttendanceSummary } from "@/lib/workspace-mvp.functions";

type Work = NonNullable<
  Awaited<ReturnType<typeof listFounderAttendanceSummary>>["items"][number]["work"]
>;

const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** The tasks added for one member on the chosen day, shown under their attendance row. */
export function DayWork({ id, name, work }: { id: string; name: string; work: Work }) {
  return (
    <div id={id} role="region" aria-label={`Work by ${name}`} className="rounded-lg bg-secondary/40 px-4 py-1">
      <ul className="divide-y">
        {work.map((task) => {
          const done = task.status === "done";
          const facts = [
            task.client,
            `Added ${clock.format(new Date(task.added_at))}`,
            task.due_on && `Due ${day.format(new Date(`${task.due_on}T12:00:00+05:30`))}`,
            done && task.completed_at && `Completed ${day.format(new Date(task.completed_at))}, ${clock.format(new Date(task.completed_at))}`,
          ].filter(Boolean);
          return (
            <li key={task.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium [overflow-wrap:anywhere]">{task.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{facts.join(", ")}</p>
                {task.details && (
                  <p className="mt-1.5 max-w-prose whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
                    {task.details}
                  </p>
                )}
              </div>
              <span className={`shrink-0 ${done ? "status-pill is-good" : "status-pill is-warn"}`}>
                {done ? "Completed" : "Pending"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
