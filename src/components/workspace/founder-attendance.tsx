import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DeleteRecordButton } from "@/components/workspace/delete-record-button";
import {
  deleteWorkspaceLeave,
  getAttendanceReport,
  listFounderAttendanceSummary,
  reviewWorkspaceLeave,
  saveWorkspaceAttendanceDay,
} from "@/lib/workspace-mvp.functions";
import {
  attendanceInputTime,
  attendanceStatuses,
  indiaAttendanceDate,
  statusHasTimes,
} from "@/lib/workspace-mvp";
import { formatWorked, workedMinutes } from "@/lib/attendance-report";
import { leaveDates } from "./take-leave";

type Row = Awaited<ReturnType<typeof listFounderAttendanceSummary>>["items"][number];
const shortTime = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const time = (value: string | null) => (value ? shortTime.format(new Date(value)) : "–");
const text = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");
const statusNames: Record<string, string> = {
  present: "Present",
  late: "Late",
  half_day: "Half day",
  absent: "Absent",
  leave: "On leave",
  holiday: "Holiday",
  unmarked: "Not recorded yet",
};
function statusOf(row: Row) {
  const noClockOut = row.reason !== null;
  return {
    name: noClockOut ? "No clock out" : (statusNames[row.status] ?? row.status),
    note: noClockOut
      ? "Counted as leave until a clock out is added"
      : row.status === "leave" && row.leave?.status === "pending"
        ? "Waiting for your approval"
        : row.leave && row.clock_in_at
          ? "Clocked in on a leave day"
          : null,
    tone: ["present", "late", "half_day"].includes(row.status)
      ? "status-pill is-good"
      : row.status === "absent"
        ? "status-pill is-bad"
        : row.status === "unmarked" || row.status === "holiday"
          ? "status-pill is-quiet"
          : "status-pill is-warn",
  };
}

function useAttendanceRefresh() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["workspace-mvp"] }),
      client.invalidateQueries({ queryKey: ["workspace-leaves"] }),
    ]);
}

export function FounderAttendance({ founderId, history = true }: { founderId: string; history?: boolean }) {
  const list = useServerFn(listFounderAttendanceSummary);
  const today = indiaAttendanceDate();
  const [date, setDate] = useState(today);
  const [managing, setManaging] = useState<Row | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const query = useQuery({
    queryKey: ["workspace-mvp", "founder", "attendance-summary", founderId, date],
    queryFn: () => list({ data: { date } }),
    refetchInterval: 30_000,
    retry: false,
  });
  const rows = query.data?.items ?? [];
  const counts = [
    ["Present", rows.filter((row) => ["present", "late", "half_day"].includes(row.status)).length],
    ["On leave", rows.filter((row) => row.status === "leave").length],
    ["Absent", rows.filter((row) => row.status === "absent").length],
  ] as const;
  const hours = (row: Row) => {
    if (!row.clock_in_at) return "–";
    if (row.clock_out_at) return formatWorked(workedMinutes(row.clock_in_at, row.clock_out_at));
    return date === today && !row.reason
      ? `${formatWorked(workedMinutes(row.clock_in_at, now.toISOString()))} so far`
      : "–";
  };
  return (
    <section className="space-y-4 workspace-panel" aria-label="Team attendance">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold">Team attendance</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Attendance date"
            type="date"
            className="w-auto"
            max={today}
            value={date}
            onChange={(event) => setDate(event.target.value || today)}
          />
          {history && (
            <Button asChild variant="outline">
              <Link to="/ops/$module" params={{ module: "attendance" }}>
                Attendance history
              </Link>
            </Button>
          )}
        </div>
      </div>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading attendance…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          Could not load attendance.
        </p>
      )}
      {query.data && (
        <>
          <dl className="clock-row">
            {counts.map(([name, count]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{count}</dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto rounded-xl border">
            <table className="task-table w-full border-collapse text-left text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  {["Member", "Status", "Clock in", "Clock out", "Working hours", "Manage"].map((name) => (
                    <th key={name} className="px-3 py-3 font-semibold">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => {
                  const status = statusOf(row);
                  return (
                    <tr key={row.member_id}>
                      <td className="px-3 py-3 font-semibold">{row.name}</td>
                      <td data-label="Status" className="px-3 py-3">
                        <span className="min-w-0">
                          <span className={status.tone}>{status.name}</span>
                          {status.note && (
                            <span className="mt-1 block text-xs text-muted-foreground">{status.note}</span>
                          )}
                          {row.leave && (
                            <span className="mt-1 block max-w-64 break-words text-xs text-muted-foreground">
                              {leaveDates(row.leave)}, {row.leave.reason}
                            </span>
                          )}
                        </span>
                      </td>
                      <td data-label="Clock in" className="whitespace-nowrap px-3 py-3">{time(row.clock_in_at)}</td>
                      <td data-label="Clock out" className="whitespace-nowrap px-3 py-3">{time(row.clock_out_at)}</td>
                      <td data-label="Working hours" className="whitespace-nowrap px-3 py-3 tabular-nums">{hours(row)}</td>
                      <td className="px-3 py-3">
                        <Button
                          type="button"
                          size="sm"
                          variant={row.leave?.status === "pending" ? "default" : "outline"}
                          className="min-h-11"
                          aria-label={`Manage ${row.name}`}
                          onClick={() => setManaging(row)}
                        >
                          {row.leave?.status === "pending" ? "Review leave" : "Manage"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="text-sm text-muted-foreground">No team members yet.</p>}
        </>
      )}
      <Dialog open={managing !== null} onOpenChange={(open) => !open && setManaging(null)}>
        <DialogContent className="max-h-[calc(100dvh_-_1rem)] overflow-y-auto">
          {managing && (
            <ManageDay
              key={`${managing.member_id}-${date}`}
              row={managing}
              date={date}
              onDone={() => setManaging(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ManageDay({ row, date, onDone }: { row: Row; date: string; onDone: () => void }) {
  const refresh = useAttendanceRefresh();
  const save = useServerFn(saveWorkspaceAttendanceDay);
  const review = useServerFn(reviewWorkspaceLeave);
  const remove = useServerFn(deleteWorkspaceLeave);
  const [status, setStatus] = useState<string>(
    row.recorded ?? (row.status === "unmarked" ? "present" : row.status),
  );
  const done = (message: string) => async () => {
    toast.success(message);
    onDone();
    await refresh();
  };
  const store = useMutation({ mutationFn: save, onSuccess: done("Attendance saved") });
  const approve = useMutation({ mutationFn: review, onSuccess: done("Leave approved") });
  const reject = useMutation({ mutationFn: review, onSuccess: done("Leave rejected") });
  const erase = useMutation({ mutationFn: remove, onSuccess: done("Leave deleted") });
  const [confirming, setConfirming] = useState(false);
  const busy = [store, approve, reject, erase].some((entry) => entry.isPending);
  const failure = [store, approve, reject, erase].find((entry) => entry.isError)?.error;
  const losesTimes = Boolean(row.clock_in_at) && !statusHasTimes(status);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    store.mutate({
      data: {
        member_id: row.member_id,
        date,
        status: status as (typeof attendanceStatuses)[number],
        clockIn: String(form.get("clockIn") ?? "") || undefined,
        clockOut: String(form.get("clockOut") ?? "") || undefined,
        seen: row.id ? { clock_in_at: row.clock_in_at, clock_out_at: row.clock_out_at } : null,
      },
    });
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{row.name}</DialogTitle>
        <DialogDescription>
          Attendance for{" "}
          {new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" }).format(
            new Date(`${date}T00:00:00Z`),
          )}
        </DialogDescription>
      </DialogHeader>
      {row.leave && (
        <div className="space-y-3 rounded-lg bg-muted p-3 text-sm">
          <p className="break-words">
            <strong>
              {row.leave.status === "pending" ? "Leave request" : "Approved leave"}: {leaveDates(row.leave)}
            </strong>
            <span className="block">{row.leave.reason}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {row.leave.status === "pending" && (
              <>
                <Button
                  type="button"
                  className="min-h-11"
                  disabled={busy}
                  onClick={() => approve.mutate({ data: { id: row.leave!.id, decision: "approved" } })}
                >
                  Approve leave
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={busy}
                  onClick={() => reject.mutate({ data: { id: row.leave!.id, decision: "rejected" } })}
                >
                  Reject
                </Button>
              </>
            )}
            {row.leave.status === "approved" && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-destructive"
                disabled={busy}
                onClick={() =>
                  confirming ? erase.mutate({ data: { id: row.leave!.id } }) : setConfirming(true)
                }
              >
                {confirming ? `Yes, delete leave for ${leaveDates(row.leave)}` : "Delete leave"}
              </Button>
            )}
          </div>
        </div>
      )}
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-1.5">
          <Label htmlFor="manage-status">Status</Label>
          <select
            id="manage-status"
            className="min-h-11 w-full rounded-md border bg-background px-2 text-base sm:text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {attendanceStatuses.map((value) => (
              <option key={value} value={value}>
                {statusNames[value]}
              </option>
            ))}
          </select>
        </div>
        {statusHasTimes(status) ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="manage-in">Clock in</Label>
              <Input
                id="manage-in"
                name="clockIn"
                type="time"
                step="1"
                defaultValue={attendanceInputTime(row.clock_in_at)}
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="manage-out">Clock out</Label>
              <Input
                id="manage-out"
                name="clockOut"
                type="time"
                step="1"
                defaultValue={attendanceInputTime(row.clock_out_at)}
              />
            </div>
          </div>
        ) : (
          losesTimes && (
            <p className="text-sm text-destructive">
              Saving as {statusNames[status]?.toLowerCase()} removes the recorded clock in and clock out for this day.
            </p>
          )
        )}
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {text(failure)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="submit" className="min-h-11" disabled={busy}>
            {store.isPending ? "Saving…" : "Save attendance"}
          </Button>
          {row.id && <DeleteRecordButton module="attendance" id={row.id} name={row.name} date={date} />}
        </div>
      </form>
    </>
  );
}

export function MonthlyAttendanceReport({ founderId }: { founderId: string }) {
  const load = useServerFn(getAttendanceReport);
  const current = indiaAttendanceDate().slice(0, 7);
  const [month, setMonth] = useState(current);
  const query = useQuery({
    queryKey: ["workspace-mvp", "founder", "attendance-report", founderId, month],
    queryFn: () => load({ data: { month } }),
    refetchInterval: 60_000,
    retry: false,
  });
  return (
    <section className="space-y-4 workspace-panel" aria-label="Monthly report">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold">Monthly report</h2>
        <Input
          aria-label="Report month"
          type="month"
          className="w-auto"
          max={current}
          value={month}
          onChange={(event) => setMonth(event.target.value || current)}
        />
      </div>
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading report…
        </p>
      )}
      {query.isError && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">
            The monthly report could not be loaded.
          </p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {query.data && (
        <>
          <div className="overflow-x-auto rounded-xl border">
            <table className="task-table w-full border-collapse text-left text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  {["Member", "Present", "Absent", "Leave", "No clock out", "Working hours"].map((name) => (
                    <th key={name} className="px-3 py-3 font-semibold">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y tabular-nums">
                {query.data.items.map((row) => (
                  <tr key={row.member_id}>
                    <td className="px-3 py-3 font-semibold">{row.name}</td>
                    <td data-label="Present" className="px-3 py-3">{row.present}</td>
                    <td data-label="Absent" className="px-3 py-3">{row.absent}</td>
                    <td data-label="Leave" className="px-3 py-3">{row.leave}</td>
                    <td data-label="No clock out" className="px-3 py-3">{row.noClockOut}</td>
                    <td data-label="Working hours" className="px-3 py-3 font-semibold">{formatWorked(row.minutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">
            Present includes late and half days. Leave includes requests waiting for approval. Absent
            is a past working day with nothing recorded; Sundays are not counted. Days with no clock
            out add no hours until you enter a clock out time under Manage.
          </p>
        </>
      )}
    </section>
  );
}
