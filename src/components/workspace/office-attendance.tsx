import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteRecordButton } from "@/components/workspace/delete-record-button";
import { getOfficeProof } from "@/lib/office-proof-client";
import {
  listFounderAttendanceSummary,
  syncOfficeClock,
  createOfficeChallenge,
} from "@/lib/workspace-mvp.functions";
import {
  attendanceTime,
  effectiveAttendanceStatus,
  indiaAttendanceDate,
} from "@/lib/workspace-mvp";
import { useWorkspaceRole } from "./workspace-role";

const shortTime = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const text = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");
function worked(from: string, to: Date) {
  const minutes = Math.max(0, Math.floor((to.getTime() - Date.parse(from)) / 60_000));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** Clocking belongs to team members. A Founder never sees it and never sends a clock request. */
export function OfficeAttendance({ memberId }: { memberId: string }) {
  return useWorkspaceRole() === "member" ? <MemberClock memberId={memberId} /> : null;
}

function MemberClock({ memberId }: { memberId: string }) {
  const client = useQueryClient();
  const clock = useServerFn(syncOfficeClock);
  const challenge = useServerFn(createOfficeChallenge);
  const key = ["office-attendance", memberId];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { proof, problem } = await getOfficeProof(challenge, "in");
      return { ...(await clock({ data: { action: "in", proof } })), problem };
    },
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    // Keep trying until clocked in; after that only a light check is needed.
    refetchInterval: (q) => (q.state.data?.today?.clock_in_at ? 300_000 : 20_000),
    refetchIntervalInBackground: true,
    retry: 2,
    retryDelay: 2000,
  });
  const checkout = useMutation({
    mutationFn: async () => {
      const { proof, problem } = await getOfficeProof(challenge, "out");
      if (proof === null) throw new Error(problem);
      const result = await clock({ data: { action: "out", proof } });
      if (result.network !== "verified")
        throw new Error("Clock out was not recorded. Connect to the office Wi-Fi, then try again.");
      if (!result.today?.clock_out_at)
        throw new Error("Clock out was not recorded because there is no clock in for today.");
      return { ...result, problem: null };
    },
    onSuccess: async (data) => {
      client.setQueryData(key, data);
      await client.invalidateQueries({ queryKey: ["workspace-mvp", "member", "attendance"] });
    },
  });
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const data = query.data;
  const today = data?.today;
  const inAt = today?.clock_in_at;
  const outAt = today?.clock_out_at;
  const onOfficeWifi = data?.network === "verified";
  useEffect(() => {
    if (inAt) {
      void client.invalidateQueries({ queryKey: ["workspace-mvp", "member", "attendance"] });
      void client.invalidateQueries({ queryKey: ["daily-member-work"] });
    }
  }, [client, inAt, outAt]);

  const todayDate = indiaAttendanceDate(now);
  const status = today && effectiveAttendanceStatus({ ...today, date: todayDate }, todayDate, now);
  const headline = outAt
    ? "Day complete"
    : inAt
      ? "You're clocked in"
      : status && !["present", "late"].includes(status)
        ? `Marked as ${status.replaceAll("_", " ")}`
        : "Not clocked in yet";
  const guidance = !data
    ? null
    : data.network === "not_configured"
      ? "No office Wi-Fi is connected yet. Use the Office Wi-Fi panel, or ask anyone at the office to connect it."
      : onOfficeWifi
        ? null
        : (data.problem ??
          (data.proof === "rejected"
            ? "The Wi-Fi check expired. Check again, or sign out and sign in."
            : inAt && !outAt
              ? "You are away from the office Wi-Fi. Reconnect to it before you clock out."
              : inAt
                ? null
                : "This device is not on the office Wi-Fi. Connect to it and you will be clocked in automatically."));

  return (
    <section className="workspace-panel min-w-0 space-y-4" aria-label="My attendance today">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">My attendance today</p>
          <h2 className="mt-1 text-2xl font-semibold">
            {query.isPending ? "Checking your Wi-Fi…" : data ? headline : "Attendance unavailable"}
          </h2>
        </div>
        {data && (
          <span
            role="status"
            className={onOfficeWifi ? "status-pill is-good" : "status-pill is-warn"}
          >
            {onOfficeWifi ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
            {onOfficeWifi ? "On office Wi-Fi" : "Not on office Wi-Fi"}
          </span>
        )}
      </div>
      <dl className="clock-row">
        <div>
          <dt>Clock in</dt>
          <dd>{inAt ? shortTime.format(new Date(inAt)) : "–"}</dd>
        </div>
        <div>
          <dt>Clock out</dt>
          <dd>{outAt ? shortTime.format(new Date(outAt)) : "–"}</dd>
        </div>
        <div>
          <dt>Time at work</dt>
          <dd>{inAt ? worked(inAt, outAt ? new Date(outAt) : now) : "–"}</dd>
        </div>
      </dl>
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          Attendance could not be loaded: {text(query.error)} It will keep retrying.
        </p>
      )}
      {guidance && <p className="text-sm leading-relaxed text-muted-foreground">{guidance}</p>}
      <div className="flex flex-wrap gap-2">
        {inAt && !outAt && (
          <Button
            type="button"
            disabled={checkout.isPending || (!!data && !onOfficeWifi)}
            onClick={() => checkout.mutate()}
          >
            {checkout.isPending ? "Clocking out…" : "Clock out"}
          </Button>
        )}
        {!outAt && (
          <Button
            type="button"
            variant={inAt ? "outline" : "default"}
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {query.isFetching ? "Checking Wi-Fi…" : inAt ? "Check Wi-Fi" : "Check Wi-Fi and clock in"}
          </Button>
        )}
      </div>
      {checkout.isError && (
        <p role="alert" className="text-sm text-destructive">
          {text(checkout.error)}
        </p>
      )}
    </section>
  );
}

export function FounderAttendance({ founderId }: { founderId: string }) {
  const list = useServerFn(listFounderAttendanceSummary);
  const [selectedDate, setSelectedDate] = useState(() => indiaAttendanceDate());
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["workspace-mvp", "founder", "attendance-summary", founderId, selectedDate],
    queryFn: () => list({ data: { date: selectedDate } }),
    refetchInterval: 30_000,
    retry: false,
  });
  return (
    <section className="space-y-3 workspace-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Team attendance overview</h2>
        <Button asChild variant="outline" size="sm">
          <Link to="/ops/$module" params={{ module: "attendance" }}>
            Attendance history
          </Link>
        </Button>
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
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="overview-attendance-date" className="text-sm font-medium">Attendance date</label>
        <input
          id="overview-attendance-date" type="date" max={indiaAttendanceDate()}
          value={selectedDate} onChange={(event) => setSelectedDate(event.target.value || indiaAttendanceDate())}
          className="max-w-full rounded-md border bg-background px-3 py-2 text-sm text-foreground"
        />
      </div>
      {query.data && (() => {
        const groups = [
          { key: "present", title: "Present", rows: query.data.items.filter((item) => ["present", "late", "half_day"].includes(item.status)) },
          { key: "absent", title: "Absent", rows: query.data.items.filter((item) => item.status === "absent") },
          { key: "leave", title: "Leave", rows: query.data.items.filter((item) => item.status === "leave") },
        ];
        const unmarked = query.data.items.filter((item) => item.status === "unmarked").length;
        return <>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
            {groups.map((group) => (
              <details key={`${selectedDate}-${group.key}`} className="group min-w-0 overflow-hidden rounded-lg border bg-secondary/20">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0"><span className="block text-xs text-muted-foreground">{group.title}</span>
                    <span className="block text-2xl font-bold tabular-nums">{group.rows.length}</span></span>
                  <span aria-hidden="true" className="shrink-0 text-muted-foreground group-open:rotate-180">⌄</span>
                </summary>
                <div className="max-h-64 space-y-2 overflow-y-auto border-t p-3">
                  {group.rows.length ? group.rows.map((item) => (
                    <div key={item.member_id} className="min-w-0 rounded-md bg-card p-2 text-sm">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <p className="min-w-0 break-words font-medium">{item.name}</p>
                        {item.id && (
                          <DeleteRecordButton module="attendance" id={item.id} name={item.name} date={selectedDate} compact />
                        )}
                      </div>
                      <p className="break-words text-xs text-muted-foreground">
                        {item.reason ?? group.title}
                        {item.clock_in_at ? ` · In ${attendanceTime(item.clock_in_at)}` : ""}
                        {item.clock_out_at ? ` · Out ${attendanceTime(item.clock_out_at)}` : ""}
                      </p>
                    </div>
                  )) : <p className="text-sm text-muted-foreground">No {group.title.toLowerCase()} members.</p>}
                </div>
              </details>
            ))}
          </div>
          {unmarked > 0 && <p className="text-xs text-muted-foreground">
            No attendance recorded yet: {unmarked}. Today and Sundays are not counted as absent.
          </p>}
          <p className="text-xs text-muted-foreground">After midnight, a day with no clock out is listed under Leave. The recorded times are kept, and you can correct them in Attendance history.</p>
        </>;
      })()}
    </section>
  );
}
