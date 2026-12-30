import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
import { formatWorked, wasPresent, workedMinutes, type DayState } from "@/lib/attendance-report";
import { leaveDates } from "./take-leave";

type Row = Awaited<ReturnType<typeof listFounderAttendanceSummary>>["items"][number];
const shortTime = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const time = (value: string | null) => (value ? shortTime.format(new Date(value)) : "–");
const fullDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "UTC" });
const longDate = (value: string) => fullDate.format(new Date(`${value}T00:00:00Z`));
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
      ? "Add the clock out time to count these hours"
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

function useReport(founderId: string, month: string) {
  const load = useServerFn(getAttendanceReport);
  return useQuery({
    queryKey: ["workspace-mvp", "founder", "attendance-report", founderId, month],
    queryFn: () => load({ data: { month } }),
    refetchInterval: 60_000,
    retry: false,
  });
}

/** Daily table and monthly calendar share one date: picking a day in the calendar opens it in the table. */
export function FounderAttendance({ founderId, history = true }: { founderId: string; history?: boolean }) {
  const list = useServerFn(listFounderAttendanceSummary);
  const today = indiaAttendanceDate();
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [managing, setManaging] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const table = useRef<HTMLElement>(null);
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
  const monthReport = useReport(founderId, date.slice(0, 7));
  const totals = new Map((monthReport.data?.items ?? []).map((item) => [item.member_id, item]));
  const rows = query.data?.items ?? [];
  const minutes = (row: Row) =>
    row.clock_in_at && !row.reason
      ? workedMinutes(row.clock_in_at, row.clock_out_at ?? (date === today ? now.toISOString() : null))
      : 0;
  const running = (row: Row) => Boolean(row.clock_in_at) && !row.clock_out_at && !row.reason && date === today;
  const count = (test: (row: Row) => boolean) => String(rows.filter(test).length);
  const summary = [
    ["Present", count((row) => wasPresent(row.status as DayState))],
    ["On leave", count((row) => row.status === "leave" && !row.reason)],
    ["Absent", count((row) => row.status === "absent")],
    ["No clock out", count((row) => row.reason !== null)],
    ["Not recorded", count((row) => row.status === "unmarked")],
    ["Team working hours", formatWorked(rows.reduce((sum, row) => sum + minutes(row), 0))],
  ];
  const chooseDate = (next: string) => {
    setDate(next);
    setMonth(next.slice(0, 7));
  };
  const managed = rows.find((row) => row.member_id === managing);
  return (
    <>
      <section ref={table} className="scroll-mt-20 space-y-4 workspace-panel" aria-label="Team attendance">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Team attendance</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {date === today ? "Today, " : ""}
              {longDate(date)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {date !== today && (
              <Button type="button" variant="outline" onClick={() => chooseDate(today)}>
                Today
              </Button>
            )}
            <Input
              aria-label="Attendance date"
              type="date"
              className="w-auto"
              max={today}
              value={date}
              onChange={(event) => chooseDate(event.target.value || today)}
            />
            {history && (
              <Button asChild variant="outline">
                <Link to="/ops/$module" params={{ module: "attendance" }}>
                  Open Attendance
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
            <dl className="stat-row">
              {summary.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="overflow-x-auto rounded-xl border">
              <table className="task-table w-full border-collapse text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    {["Member", "Status", "Clock in", "Clock out", "Working hours", "This month", "Actions"].map(
                      (name) => (
                        <th key={name} className="px-3 py-3 font-semibold">
                          {name}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((row) => {
                    const status = statusOf(row);
                    const total = totals.get(row.member_id);
                    return (
                      <tr key={row.member_id}>
                        <td className="px-3 py-3 font-semibold [overflow-wrap:anywhere]">{row.name}</td>
                        <td data-label="Status" className="px-3 py-3">
                          <span className="min-w-0">
                            <span className={status.tone}>{status.name}</span>
                            {status.note && (
                              <span className="mt-1 block text-xs text-muted-foreground">{status.note}</span>
                            )}
                            {row.leave && (
                              <span className="mt-1 block max-w-56 break-words text-xs text-muted-foreground">
                                {leaveDates(row.leave)}, {row.leave.reason}
                              </span>
                            )}
                          </span>
                        </td>
                        <td data-label="Clock in" className="whitespace-nowrap px-3 py-3">{time(row.clock_in_at)}</td>
                        <td data-label="Clock out" className="whitespace-nowrap px-3 py-3">{time(row.clock_out_at)}</td>
                        <td data-label="Working hours" className="whitespace-nowrap px-3 py-3 tabular-nums">
                          <span className="font-semibold">
                            {minutes(row) || running(row) ? formatWorked(minutes(row)) : "–"}
                            {running(row) && (
                              <span className="block text-xs font-normal text-muted-foreground">Still working</span>
                            )}
                          </span>
                        </td>
                        <td data-label="This month" className="px-3 py-3 tabular-nums">
                          {total ? (
                            <span>
                              <span className="font-semibold">{formatWorked(total.minutes)}</span>
                              <span className="block text-xs text-muted-foreground">
                                {total.present} present, {total.absent} absent, {total.leave} leave
                              </span>
                            </span>
                          ) : (
                            "–"
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <RowActions
                            row={row}
                            date={date}
                            running={running(row)}
                            onManage={() => setManaging(row.member_id)}
                          />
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
      </section>
      <MonthlyReport
        founderId={founderId}
        month={month}
        date={date}
        onMonth={setMonth}
        onDay={(day, memberId) => {
          setDate(day);
          if (memberId) setManaging(memberId);
          else table.current?.scrollIntoView({ block: "start" });
        }}
      />
      <Dialog open={managing !== null} onOpenChange={(open) => !open && setManaging(null)}>
        <DialogContent className="max-h-[calc(100dvh_-_1rem)] overflow-y-auto">
          {managed ? (
            <ManageDay
              key={`${managed.member_id}-${date}`}
              latest={managed}
              date={date}
              onDone={() => setManaging(null)}
            />
          ) : (
            <DialogHeader>
              <DialogTitle>Attendance</DialogTitle>
              <DialogDescription>
                {query.isError ? "This day could not be loaded. Close this and try again." : "Loading this day…"}
              </DialogDescription>
            </DialogHeader>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The next likely step for each member is one tap; everything else is under Manage. */
function RowActions({
  row,
  date,
  running,
  onManage,
}: {
  row: Row;
  date: string;
  running: boolean;
  onManage: () => void;
}) {
  const refresh = useAttendanceRefresh();
  const save = useServerFn(saveWorkspaceAttendanceDay);
  const review = useServerFn(reviewWorkspaceLeave);
  const mark = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      toast.success(`Attendance saved for ${row.name}`);
      await refresh();
    },
  });
  const decide = useMutation({
    mutationFn: review,
    onSuccess: async () => {
      toast.success(`Leave reviewed for ${row.name}`);
      await refresh();
    },
  });
  const busy = mark.isPending || decide.isPending;
  const failure = mark.error ?? decide.error;
  const pending = row.leave?.status === "pending" ? row.leave : null;
  const set = (status: "leave" | "absent") =>
    mark.mutate({ data: { member_id: row.member_id, date, status, seen: null } });
  const action = (name: string, run: () => void, primary = false) => (
    <Button
      type="button"
      size="sm"
      variant={primary ? "default" : "outline"}
      className="min-h-10"
      aria-label={`${name}: ${row.name}`}
      disabled={busy}
      onClick={run}
    >
      {name}
    </Button>
  );
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {pending && (
          <>
            {action("Approve", () => decide.mutate({ data: { id: pending.id, decision: "approved" } }), true)}
            {action("Reject", () => decide.mutate({ data: { id: pending.id, decision: "rejected" } }))}
          </>
        )}
        {running &&
          action("Clock out", () =>
            mark.mutate({
              data: {
                member_id: row.member_id,
                date,
                status: (row.recorded ?? "present") as (typeof attendanceStatuses)[number],
                clockIn: attendanceInputTime(row.clock_in_at),
                clockOut: attendanceInputTime(new Date().toISOString()),
                seen: { clock_in_at: row.clock_in_at, clock_out_at: row.clock_out_at },
              },
            }),
          )}
        {!row.id && !pending && (
          <>
            {action("Leave", () => set("leave"))}
            {row.status === "unmarked" && action("Absent", () => set("absent"))}
          </>
        )}
        {action(row.reason ? "Add clock out" : row.id || pending ? "Manage" : "Add times", onManage, Boolean(row.reason))}
      </div>
      {failure && (
        <p role="alert" className="mt-1 max-w-56 text-xs text-destructive">
          {text(failure)}
        </p>
      )}
    </div>
  );
}

function ManageDay({ latest, date, onDone }: { latest: Row; date: string; onDone: () => void }) {
  // Keep what was on screen when this opened, so a background refresh cannot hide a newer clock out.
  const [row] = useState(latest);
  const refresh = useAttendanceRefresh();
  const save = useServerFn(saveWorkspaceAttendanceDay);
  const review = useServerFn(reviewWorkspaceLeave);
  const remove = useServerFn(deleteWorkspaceLeave);
  const [status, setStatus] = useState<string>(
    row.recorded ?? (["unmarked", "absent"].includes(row.status) ? "present" : row.status),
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
          Attendance for {longDate(date)}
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

const shiftMonth = (month: string, by: number) => {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
};
const dayNames: Record<DayState, [string, string]> = {
  present: ["Present", "P"],
  late: ["Late", "P"],
  half_day: ["Half day", "½"],
  absent: ["Absent", "A"],
  leave: ["Leave", "L"],
  holiday: ["Holiday", "H"],
  no_clock_out: ["No clock out", "?"],
  none: ["", ""],
};
const dayTones: Record<DayState, string> = {
  present: "is-good",
  late: "is-good",
  half_day: "is-good",
  absent: "is-bad",
  leave: "is-warn",
  holiday: "",
  no_clock_out: "is-warn",
  none: "",
};

function MonthlyReport({
  founderId,
  month,
  date,
  onMonth,
  onDay,
}: {
  founderId: string;
  month: string;
  date: string;
  onMonth: (month: string) => void;
  onDay: (date: string, memberId: string | null) => void;
}) {
  const today = indiaAttendanceDate();
  const query = useReport(founderId, month);
  const [memberId, setMemberId] = useState<string | null>(null);
  const items = query.data?.items ?? [];
  const member = items.find((item) => item.member_id === memberId);
  const shown = member ? [member] : items;
  const sum = (key: "present" | "absent" | "leave" | "noClockOut" | "minutes") =>
    shown.reduce((total, item) => total + item[key], 0);
  const [year, number] = month.split("-").map(Number) as [number, number];
  const blanks = (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7;
  const title = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
  const dates = (items[0]?.days ?? []).map((day) => day.date);
  return (
    <section className="space-y-5 workspace-panel" aria-label="Monthly report">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Monthly report</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {member ? member.name : "Whole team"}, {title}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" aria-label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))}>
            <ChevronLeft />
          </Button>
          <Input
            aria-label="Report month"
            type="month"
            className="w-auto"
            max={today.slice(0, 7)}
            value={month}
            onChange={(event) => onMonth(event.target.value || today.slice(0, 7))}
          />
          <Button
            type="button"
            variant="outline"
            aria-label="Next month"
            disabled={month >= today.slice(0, 7)}
            onClick={() => onMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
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
          <div role="group" aria-label="Choose a member" className="member-tiles">
            <button type="button" aria-pressed={!member} onClick={() => setMemberId(null)}>
              <strong>Whole team</strong>
              <span className="member-hours">{formatWorked(items.reduce((total, item) => total + item.minutes, 0))}</span>
              <span>{items.length} members</span>
            </button>
            {items.map((item) => (
              <button
                key={item.member_id}
                type="button"
                aria-pressed={item.member_id === memberId}
                onClick={() => setMemberId(item.member_id)}
              >
                <strong>{item.name}</strong>
                <span className="member-hours">{formatWorked(item.minutes)}</span>
                <span>
                  {item.present} present, {item.absent} absent, {item.leave} leave
                  {item.noClockOut > 0 && `, ${item.noClockOut} no clock out`}
                </span>
              </button>
            ))}
          </div>
          <dl className="stat-row">
            {(
              [
                ["Present", sum("present")],
                ["Absent", sum("absent")],
                ["Leave", sum("leave")],
                ["No clock out", sum("noClockOut")],
                ["Working hours", formatWorked(sum("minutes"))],
              ] as const
            ).map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="report-calendar">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
              <span key={name} className={name === "Sun" ? "report-weekday text-destructive" : "report-weekday"}>
                {name}
              </span>
            ))}
            {Array.from({ length: blanks }, (_, index) => (
              <span key={`blank-${index}`} aria-hidden="true" />
            ))}
            {dates.map((day, index) => {
              const states = shown.map((item) => item.days[index]!);
              const count = (test: (state: DayState) => boolean) => states.filter((entry) => test(entry.state)).length;
              const own = states[0]!;
              const lines = member
                ? own.state === "none"
                  ? []
                  : [
                      { long: dayNames[own.state][0], short: dayNames[own.state][1], tone: dayTones[own.state] },
                      ...(own.minutes ? [{ long: formatWorked(own.minutes), short: `${Math.round(own.minutes / 60)}h`, tone: "" }] : []),
                    ]
                : [
                    { n: count(wasPresent), name: "present", letter: "P", tone: "is-good" },
                    { n: count((state) => state === "leave"), name: "leave", letter: "L", tone: "is-warn" },
                    { n: count((state) => state === "absent"), name: "absent", letter: "A", tone: "is-bad" },
                    { n: count((state) => state === "no_clock_out"), name: "no clock out", letter: "?", tone: "is-warn" },
                  ]
                    .filter((line) => line.n > 0)
                    .map((line) => ({ long: `${line.n} ${line.name}`, short: `${line.n}${line.letter}`, tone: line.tone }));
              const sunday = (blanks + index) % 7 === 6;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={day > today}
                  aria-pressed={day === date}
                  aria-current={day === today ? "date" : undefined}
                  aria-label={`${longDate(day)}: ${lines.map((line) => line.long).join(", ") || "nothing recorded"}`}
                  className={`report-day ${sunday ? "is-sunday" : ""}`}
                  onClick={() => onDay(day, memberId)}
                >
                  <span className="report-number">{index + 1}</span>
                  {lines.map((line) => (
                    <span key={line.long} className={`report-line ${line.tone}`}>
                      <span className="hidden sm:inline">{line.long}</span>
                      <span className="sm:hidden">{line.short}</span>
                    </span>
                  ))}
                </button>
              );
            })}
          </div>
          <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">
            {member
              ? `Choose a day to change ${member.name}'s attendance.`
              : "Choose a day to open it in Team attendance above, or choose a member to see their own calendar."}{" "}
            <span className="sm:hidden">P is present, A absent, L leave, and ? no clock out. </span>
            Present includes late and half days. Leave includes requests waiting for approval. Absent is a past
            working day with nothing recorded, not counting Sundays. Days with no clock out add no hours.
          </p>
        </>
      )}
    </section>
  );
}
