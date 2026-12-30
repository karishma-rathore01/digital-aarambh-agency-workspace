import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getOfficeProof } from "@/lib/office-proof-client";
import {
  getAttendanceReport,
  syncOfficeClock,
  createOfficeChallenge,
} from "@/lib/workspace-mvp.functions";
import {
  effectiveAttendanceStatus,
  indiaAttendanceDate,
} from "@/lib/workspace-mvp";
import { formatWorked, workedMinutes } from "@/lib/attendance-report";
import { TakeLeave, useMyLeaves } from "./take-leave";
import { useWorkspaceRole } from "./workspace-role";

const shortTime = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const text = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");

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
  const month = indiaAttendanceDate(now).slice(0, 7);
  const loadReport = useServerFn(getAttendanceReport);
  const report = useQuery({
    queryKey: ["workspace-mvp", "member", "attendance", "report", month, memberId],
    queryFn: () => loadReport({ data: { month } }),
    retry: false,
  });
  const leaves = useMyLeaves();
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
  const todayMinutes = inAt ? workedMinutes(inAt, outAt ?? now.toISOString()) : 0;
  // The report holds finished days, so today is added only while it is still running.
  const monthMinutes =
    report.data && (report.data.items[0]?.minutes ?? 0) + (inAt && !outAt ? todayMinutes : 0);
  const onLeave =
    !inAt &&
    (status === "leave" ||
      (leaves.data ?? []).some(
        (leave) =>
          leave.status !== "rejected" && leave.start_date <= todayDate && leave.end_date >= todayDate,
      ));
  const headline = outAt
    ? "Day complete"
    : inAt
      ? "You're clocked in"
      : onLeave
        ? "On leave today"
      : status && !["present", "late"].includes(status)
        ? `Marked as ${status.replaceAll("_", " ")}`
        : "Not clocked in yet";
  const guidance = !data || onLeave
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
      <dl className="clock-row is-four">
        <div>
          <dt>Clock in</dt>
          <dd>{inAt ? shortTime.format(new Date(inAt)) : "–"}</dd>
        </div>
        <div>
          <dt>Clock out</dt>
          <dd>{outAt ? shortTime.format(new Date(outAt)) : "–"}</dd>
        </div>
        <div>
          <dt>Working hours today</dt>
          <dd>{inAt ? formatWorked(todayMinutes) : "–"}</dd>
        </div>
        <div>
          <dt>Total this month</dt>
          <dd>{monthMinutes === undefined ? "–" : formatWorked(monthMinutes)}</dd>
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
        {!outAt && status !== "leave" && (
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
      <TakeLeave clockedIn={Boolean(inAt)} />
    </section>
  );
}
