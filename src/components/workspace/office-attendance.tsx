import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  configureOfficeNetwork,
  listFounderAttendanceToday,
  syncOfficeClock,
  createOfficeChallenge,
} from "@/lib/workspace-mvp.functions";
import { attendanceTime } from "@/lib/workspace-mvp";

const WORKER_URL = "https://aarambh-office-verifier.digitialaarambh.workers.dev/proof";
async function getOfficeProof(issue: (args: { data: { purpose: "status" | "enroll" | "in" | "out" } }) => Promise<string>,
  purpose: "status" | "enroll" | "in" | "out"): Promise<string | null> {
  try {
    const challenge = await issue({ data: { purpose } });
    const response = await fetch(WORKER_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challenge }), cache: "no-store", credentials: "omit",
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("proof" in data) ||
        typeof data.proof !== "string" || data.proof.length > 4096) return null;
    return data.proof;
  } catch { return null; }
}

import { AttendanceTimeEditor } from "./attendance-time-editor";
import { DeleteRecordButton } from "./delete-record-button";

export function OfficeAttendance({ memberId }: { memberId: string }) {
  const client = useQueryClient();
  const clock = useServerFn(syncOfficeClock);
  const challenge = useServerFn(createOfficeChallenge);
  const key = ["office-attendance", memberId];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const proof = await getOfficeProof(challenge, "in");
      return clock({ data: { action: "in", proof } });
    },
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    refetchInterval: 30_000,
    retry: false,
  });
  const checkout = useMutation({
    mutationFn: async () => {
      const proof = await getOfficeProof(challenge, "out");
      return clock({ data: { action: "out", proof } });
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
  useEffect(() => {
    if (inAt)
      void client.invalidateQueries({ queryKey: ["workspace-mvp", "member", "attendance"] });
  }, [client, inAt, outAt]);
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <Wifi aria-hidden="true" className="size-5 text-primary" /> My attendance today
      </h2>
      <p role="status" className="text-sm text-muted-foreground">
        {query.isError
          ? "Unable to check attendance. Retry when you have a connection."
          : network === "verified"
            ? "Office network verified."
            : network === "off_network"
              ? "Connect to Airtel_bhav_0430 to clock in or out."
              : network === "not_configured"
                ? "Office network attendance has not been configured yet."
                : "Checking office network…"}
      </p>
      <p className="text-sm text-muted-foreground">
        Check-in records the first verified office connection while your dashboard is open.
      </p>
      {today && (
        <p className="text-sm">
          <span className="font-semibold capitalize">{today.status.replaceAll("_", " ")}</span>
          {today.clock_in_at && ` · In ${attendanceTime(today.clock_in_at)}`}
          {today.clock_out_at && ` · Out ${attendanceTime(today.clock_out_at)}`}
        </p>
      )}
      {today?.clock_in_at && !today.clock_out_at && (
        <Button
          type="button"
          variant="outline"
          disabled={network !== "verified" || query.isError || checkout.isPending}
          onClick={() => checkout.mutate()}
        >
          {checkout.isPending ? "Recording…" : "Clock out"}
        </Button>
      )}
      {query.isError && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          Retry
        </Button>
      )}
      {checkout.isError && (
        <p role="alert" className="text-sm text-destructive">
          Could not clock out. Please retry.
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

export function FounderAttendance({ founderId }: { founderId: string }) {
  const list = useServerFn(listFounderAttendanceToday);
  const setup = useServerFn(configureOfficeNetwork);
  const challenge = useServerFn(createOfficeChallenge);
  const client = useQueryClient();
  const networkKey = ["office-attendance-setup", founderId];
  const network = useQuery({
    queryKey: networkKey,
    queryFn: async () => setup({ data: {
      enroll: false, proof: await getOfficeProof(challenge, "status"),
    } }),
    retry: false,
  });
  const enroll = useMutation({
    mutationFn: async () => setup({ data: {
      enroll: true, proof: await getOfficeProof(challenge, "enroll"),
    } }),
    onSuccess: (data) => client.setQueryData(networkKey, data),
  });
  const query = useQuery({
    queryKey: ["workspace-mvp", "founder", "attendance-today", founderId],
    queryFn: () => list(),
    refetchInterval: 30_000,
    retry: false,
  });
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Team attendance today</h2>
        <Button asChild variant="outline" size="sm">
          <Link to="/ops/$module" params={{ module: "attendance" }}>
            Attendance history
          </Link>
        </Button>
      </div>
      <details className="rounded-lg border px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium">Office network setup</summary>
        <div className="space-y-2 py-2">
          <p className="text-muted-foreground">
            Before registering, connect to Airtel_bhav_0430 and turn off VPN. This saves the
            network’s public IP, not its Wi-Fi name.
          </p>
          {network.data?.network === "verified" ? (
            <p role="status" className="font-semibold">
              This network is registered for attendance.
            </p>
          ) : (
            <>
              {network.data?.canEnroll === false && (
                <p className="text-muted-foreground">
                  This request could not be verified for attendance. See the diagnostic below.
                </p>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={!network.data?.canEnroll || network.isFetching || enroll.isPending}
                onClick={() => enroll.mutate()}
              >
                {network.data?.network === "off_network"
                  ? "Replace registered office network"
                  : "Register current network"}
              </Button>
            </>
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
            {network.data && "edgeMetadata" in network.data.diagnostic && (
              <p className="text-xs text-muted-foreground">
                Edge metadata: {network.data.diagnostic.edgeMetadata ? "present" : "missing"}
                {" · "}Worker forwarding: {network.data.diagnostic.forwardedByWorker ? "yes" : "no"}
                {" · "}Visitor IP header: {network.data.diagnostic.visitorHeader}
              </p>
            )}
          </div>
          {(network.isError || enroll.isError) && (
            <p role="alert" className="text-destructive">
              Could not configure the network.
            </p>
          )}
        </div>
      </details>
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
      {query.data?.items.length === 0 && (
        <p className="text-sm text-muted-foreground">No attendance recorded today.</p>
      )}
      <ul className="divide-y">
        {query.data?.items.map((item) => (
          <li key={item.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
            <span className="font-medium">
              {query.data?.people.find((person) => person.id === item.assignee_id)?.name ??
                "Team member"}
            </span>
            <span className="capitalize text-muted-foreground">
              {[
                item.status?.replaceAll("_", " "),
                item.clock_in_at && `In ${attendanceTime(item.clock_in_at)}`,
                item.clock_out_at && `Out ${attendanceTime(item.clock_out_at)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <div className="flex flex-wrap gap-2">
              <AttendanceTimeEditor
                item={item}
                name={
                  query.data?.people.find((person) => person.id === item.assignee_id)?.name ??
                  "Team member"
                }
              />
              <DeleteRecordButton
                module="attendance"
                id={item.id}
                name={
                  query.data?.people.find((person) => person.id === item.assignee_id)?.name ??
                  "Team member"
                }
                date={item.date}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
