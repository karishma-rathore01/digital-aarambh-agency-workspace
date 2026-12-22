import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteRecordButton } from "@/components/workspace/delete-record-button";
import {
  configureOfficeNetwork,
  listFounderAttendanceSummary,
  syncOfficeClock,
  createOfficeChallenge,
} from "@/lib/workspace-mvp.functions";
import { attendanceTime, effectiveAttendanceStatus, indiaAttendanceDate, missingAttendanceClockOut } from "@/lib/workspace-mvp";

const WORKER_URL = "https://aarambh-office-verifier.digitialaarambh.workers.dev/proof";
type ProofResult = { proof: string | null; diagnostic: string | null };
async function getOfficeProof(issue: (args: { data: { purpose: "status" | "enroll" | "in" | "out" } }) => Promise<string>,
  purpose: "status" | "enroll" | "in" | "out"): Promise<ProofResult> {
  let challenge: string;
  try {
    challenge = await issue({ data: { purpose } });
  } catch {
    return { proof: null, diagnostic: "CHALLENGE_FAILED — Sign in again, then retry." };
  }
  try {
    const response = await fetch(WORKER_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challenge }), cache: "no-store", credentials: "omit",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return { proof: null, diagnostic: `WORKER_HTTP_${response.status} — Cloudflare proof request was rejected.` };
    }
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("proof" in data) ||
        typeof data.proof !== "string" || data.proof.length > 4096) {
      return { proof: null, diagnostic: "WORKER_RESPONSE_INVALID — Cloudflare did not return a valid proof." };
    }
    return { proof: data.proof, diagnostic: null };
  } catch {
    return { proof: null, diagnostic: "WORKER_UNREACHABLE — Check your browser network and Cloudflare access." };
  }
}


export function OfficeAttendance({ memberId }: { memberId: string }) {
  const client = useQueryClient();
  const clock = useServerFn(syncOfficeClock);
  const challenge = useServerFn(createOfficeChallenge);
  const key = ["office-attendance", memberId];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      let result = await getOfficeProof(challenge, "in");
      if (!result.proof) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        result = await getOfficeProof(challenge, "in");
      }
      return clock({ data: { action: "in", proof: result.proof } });
    },
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    refetchInterval: (q) => q.state.data?.network === "verified" ? 30_000 : 10_000,
    refetchIntervalInBackground: true,
    retry: 2,
    retryDelay: 2000,
  });
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: ["office-attendance", memberId] }); };
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [client, memberId]);
  const checkout = useMutation({
    mutationFn: async () => {
      const { proof, diagnostic } = await getOfficeProof(challenge, "out");
      if (!proof) throw new Error(diagnostic ?? "Network verification failed.");
      const result = await clock({ data: { action: "out", proof } });
      if (result.network !== "verified" || !result.today?.clock_out_at) throw new Error("Clock out not recorded. Connect to the registered office network and retry.");
      return result;
    },
    onSuccess: async (data) => {
      client.setQueryData(key, data);
      await client.invalidateQueries({ queryKey: ["workspace-mvp", "member", "attendance"] });
    },
  });
  const today = query.data?.today;
  const network = query.data?.network;
  const inAt = today?.clock_in_at;
  const outAt = today?.clock_out_at;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const todayDate = indiaAttendanceDate(now);
  const displayRecord = today && { ...today, date: todayDate };
  useEffect(() => {
    if (inAt) {
      void client.invalidateQueries({ queryKey: ["workspace-mvp", "member", "attendance"] });
      void client.invalidateQueries({ queryKey: ["daily-member-work"] });
    }
  }, [client, inAt, outAt]);
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <Wifi aria-hidden="true" className="size-5 text-primary" /> My attendance today
      </h2>
      {query.isError && <p role="alert" className="text-sm text-destructive">Attendance connection interrupted. Retrying automatically.</p>}
      {network === "off_network" && !inAt && <p className="text-sm text-muted-foreground">Automatic clock in requires the registered office connection.</p>}
      {today && (
        <p className="text-sm">
          <span className="font-semibold capitalize">{effectiveAttendanceStatus(displayRecord!, todayDate, now).replaceAll("_", " ")}</span>
          {displayRecord && missingAttendanceClockOut(displayRecord, todayDate, now) && " · Missing Clock Out"}
          {today.clock_in_at && ` · In ${attendanceTime(today.clock_in_at)}`}
          {today.clock_out_at && ` · Out ${attendanceTime(today.clock_out_at)}`}
        </p>
      )}
      {!inAt && <p className="text-sm">Clock In: automatic on office Wi-Fi, when signed in.</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={query.isFetching || network !== "verified"}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? "Checking connection…" : "Refresh office connection"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!inAt || !!outAt || checkout.isPending}
          onClick={() => checkout.mutate()}
        >
          {checkout.isPending ? "Recording…" : "Clock out"}
        </Button>
      </div>
      {query.isError && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          Retry
        </Button>
      )}
      {checkout.isError && (
        <p role="alert" className="text-sm text-destructive">
          {checkout.error instanceof Error ? checkout.error.message : "Could not clock out. Please retry."}
        </p>
      )}
    </section>
  );
}

const networkDiagnosticLabels = {
  "NET-CONTEXT": "The attendance server did not receive request context.",
  "NET-WORKER-HOP":
    "The request was forwarded by another worker. This app does not trust that route for attendance.",
  "NET-EDGE-METADATA": "The request did not include trusted Cloudflare edge metadata.",
  "NET-IP-MISSING": "The trusted request did not include a visitor IP header.",
  "NET-IP-INVALID": "The visitor IP header could not be read as a single IP address.",
  "NET-OK": "The server received a trusted network address.",
  "NET-PROOF-REQUIRED": "Could not verify this connection through Cloudflare. Use the published app on office Wi-Fi.",
  "NET-PROOF-INVALID": "The network proof was invalid or expired. Recheck the network.",
} as const;

export function OfficeNetworkSetup({ founderId }: { founderId: string }) {
  const [proofDiagnostic, setProofDiagnostic] = useState<string | null>(null);
  const setup = useServerFn(configureOfficeNetwork);
  const challenge = useServerFn(createOfficeChallenge);
  const client = useQueryClient();
  const networkKey = ["office-attendance-setup", founderId];
  const network = useQuery({
    queryKey: networkKey,
    queryFn: async () => {
      const result = await getOfficeProof(challenge, "status");
      setProofDiagnostic(result.diagnostic);
      return setup({ data: { enroll: false, proof: result.proof } });
    },
    refetchOnReconnect: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: 30_000,
    retry: 2,
  });
  const enroll = useMutation({
    mutationFn: async () => {
      const result = await getOfficeProof(challenge, "enroll");
      setProofDiagnostic(result.diagnostic);
      return setup({ data: { enroll: true, proof: result.proof } });
    },
    onSuccess: (data) => {
      client.setQueryData(networkKey, data);
      void client.invalidateQueries({ queryKey: ["office-attendance"] });
    },
  });
  return (
      <section className="rounded-2xl border bg-card p-5 text-sm">
        <h2 className="text-xl font-semibold">Office network setup</h2>
        <div className="space-y-2 py-2">
          <p className="text-muted-foreground">
            Before registering or replacing, connect to Airtel_bhav_0430 and turn off VPN.
            This saves the shared network's public IP, not its Wi-Fi name. Founder and team
            members can replace it only after fresh Cloudflare verification from the current
            office internet connection.
          </p>
          {network.data && network.data.network !== "not_configured" && network.data.network !== "verified" && (
            <p className="text-muted-foreground">Office network remains registered. This device is not currently verified; team attendance works independently.</p>
          )}
          {network.data?.network === "verified" && (
            <p role="status" className="font-semibold">
              Registered network ? Verified
            </p>
          )}
          {network.data?.canEnroll === false && network.data?.network !== "verified" && (
            <p className="text-muted-foreground">
              This request could not be verified for attendance. See the diagnostic below.
            </p>
          )}
          {network.data?.canEnroll && (
            <Button
  size="sm"
  variant="outline"
  disabled={network.isFetching || enroll.isPending}
  onClick={() => {
    const replacing = network.data?.network !== "not_configured";
    const message = replacing
      ? "Replace the shared office network? Connect to office Wi-Fi and turn off VPN first."
      : "Register this connection as the shared office network? Connect to office Wi-Fi and turn off VPN first.";

    if (window.confirm(message)) {
      enroll.mutate();
    }
  }}
>
  {network.data?.network === "not_configured"
    ? "Register current network"
    : "Replace Registered Network"}
</Button>
                      )}
          <div className="space-y-2 rounded-md bg-secondary/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">Network diagnostics</h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={network.isFetching || enroll.isPending}
                onClick={() => void network.refetch()}
              >
                {network.isFetching ? "Checking…" : "Recheck network"}
              </Button>
            </div>
            {network.data && (
              <p role="status" className="break-words text-sm text-muted-foreground">
                <strong className="font-mono text-foreground">
                  {network.data.diagnostic.code}
                </strong>
                {" · "}
                {networkDiagnosticLabels[network.data.diagnostic.code]}
              </p>
            )}
            {proofDiagnostic && (
              <p role="alert" className="break-words text-sm text-destructive">
                Browser proof diagnostic: {proofDiagnostic}
              </p>
            )}
            {network.data?.diagnostic.code === "NET-PROOF-INVALID" && !proofDiagnostic && (
              <p className="text-xs text-muted-foreground">
                Cloudflare returned a proof, but the attendance server rejected it. Verify that
                OFFICE_VERIFIER_KEY matches on the Worker and the application server, and sign in again.
              </p>
            )}
            {network.data && "edgeMetadata" in network.data.diagnostic && (
              <p className="text-xs text-muted-foreground">
                Edge metadata: {network.data.diagnostic.edgeMetadata ? "present" : "missing"}
                {" · "}Worker forwarding: {(network.data.diagnostic as { forwardedByWorker?: unknown }).forwardedByWorker ? "yes" : "no"}
                {" · "}Visitor IP header: {String((network.data.diagnostic as { visitorHeader?: unknown }).visitorHeader ?? "none")}
              </p>
            )}
          </div>
          {(network.isError || enroll.isError) && (
            <p role="alert" className="text-destructive">
              Could not configure the network.
            </p>
          )}
        </div>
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
    <section className="space-y-3 rounded-2xl border bg-card p-5">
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
            {unmarked} member(s) have no attendance recorded for this date; not counted as absent on ongoing days or Sundays.
          </p>}
          <p className="text-xs text-muted-foreground">From 10:00 PM IST on the attendance date, missing Clock Out appears under Leave (Missing Clock Out). This is a calculated classification; original time records are preserved. Founder can correct times in Attendance history.</p>
        </>;
      })()}
    </section>
  );
}
