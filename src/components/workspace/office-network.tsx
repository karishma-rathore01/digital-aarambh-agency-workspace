import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { History, RefreshCw, Router } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getOfficeProof } from "@/lib/office-proof-client";
import {
  configureOfficeNetwork,
  createOfficeChallenge,
  restoreOfficeNetwork,
  saveOfficeAddress,
} from "@/lib/workspace-mvp.functions";
import type { OfficeAddress } from "@/lib/workspace-mvp";
import { useWorkspaceRole } from "./workspace-role";

const when = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const text = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");
const shown = (entry: OfficeAddress) =>
  entry.address ? `${entry.address}${entry.kind === "IPv6" ? "/64" : ""}` : "Registered";
function origin(entry: OfficeAddress) {
  if (!entry.registeredAt || entry.source === "imported") return "Registered earlier";
  const how = { wifi: "Connected", manual: "Entered", restored: "Restored", imported: "" }[
    entry.source ?? "wifi"
  ];
  return `${how} by ${entry.registeredBy ?? "a team member"}, ${when.format(new Date(entry.registeredAt))}`;
}

/**
 * The shared office Wi-Fi. Whoever connects it, Founder or member, connects it for everyone.
 * The Founder can use this panel from any internet connection.
 */
export function OfficeNetwork({ userId }: { userId: string }) {
  const founder = useWorkspaceRole() === "founder";
  const setup = useServerFn(configureOfficeNetwork);
  const challenge = useServerFn(createOfficeChallenge);
  const saveAddress = useServerFn(saveOfficeAddress);
  const restore = useServerFn(restoreOfficeNetwork);
  const client = useQueryClient();
  const key = ["office-network", userId];
  const [confirming, setConfirming] = useState(false);
  const [address, setAddress] = useState("");

  const network = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { proof, problem } = await getOfficeProof(challenge, "status");
      return { ...(await setup({ data: { enroll: false, proof } })), problem };
    },
    refetchOnReconnect: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: 60_000,
    retry: 2,
  });
  const refresh = async (message: string) => {
    toast.success(message);
    await Promise.all([
      client.invalidateQueries({ queryKey: key }),
      client.invalidateQueries({ queryKey: ["office-attendance"] }),
    ]);
  };
  const enroll = useMutation({
    mutationFn: async () => {
      const { proof, problem } = await getOfficeProof(challenge, "enroll");
      if (proof === null) throw new Error(problem);
      return setup({ data: { enroll: true, proof } });
    },
    onSuccess: () => refresh("Office Wi-Fi connected for the whole team"),
  });
  const manual = useMutation({
    mutationFn: () => saveAddress({ data: { address } }),
    onSuccess: async () => {
      setAddress("");
      await refresh("Office address saved for the whole team");
    },
  });
  const reuse = useMutation({
    mutationFn: (id: string) => restore({ data: { id } }),
    onSuccess: () => refresh("Previous office network restored"),
  });

  const data = network.data;
  const active = data?.addresses.filter((entry) => entry.active) ?? [];
  const past = data?.addresses.filter((entry) => !entry.active) ?? [];
  const connected = active.length > 0;
  const here = data?.network === "verified";
  const failure = [enroll, manual, reuse].find((entry) => entry.isError)?.error;
  const busy = enroll.isPending || manual.isPending || reuse.isPending;
  const proofProblem =
    data?.problem ??
    (data?.proof === "rejected"
      ? "The server did not accept this Wi-Fi check. Sign in again. If it continues, OFFICE_VERIFIER_KEY differs between Cloudflare and the app."
      : null);

  return (
    <section className="workspace-panel min-w-0 space-y-4" aria-label="Office Wi-Fi">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Router aria-hidden="true" className="size-5 text-primary" /> Office Wi-Fi
        </h2>
        {data && (
          <span role="status" className={connected ? "status-pill is-good" : "status-pill is-warn"}>
            {connected ? "Connected for everyone" : "Not connected yet"}
          </span>
        )}
      </div>
      {network.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Checking the office Wi-Fi…
        </p>
      )}
      {network.isError && (
        <p role="alert" className="text-sm text-destructive">
          The office Wi-Fi status could not be loaded: {text(network.error)}
        </p>
      )}
      {data && (
        <>
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            {founder
              ? "You can manage this from any internet connection. Team members need to be on the office Wi-Fi to clock in and clock out."
              : here
                ? "This device is on the office Wi-Fi, so you can clock in and clock out."
                : "If you are at the office and this device isn't recognised, connect it here. That fixes it for the whole team."}
          </p>
          {connected && (
            <ul className="divide-y border-y">
              {active.map((entry) => (
                <li
                  key={entry.kind}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
                >
                  <span className="min-w-0">
                    <span className="mr-2 text-muted-foreground">{entry.kind}</span>
                    <span className="break-all font-semibold">{shown(entry)}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{origin(entry)}</span>
                </li>
              ))}
            </ul>
          )}
          {proofProblem && !founder && (
            <p role="alert" className="text-sm text-destructive">
              {proofProblem}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {!here && (
              <Button
                variant={connected ? "outline" : "default"}
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                {enroll.isPending
                  ? "Connecting…"
                  : connected
                    ? "Replace with this Wi-Fi"
                    : "Connect this Wi-Fi"}
              </Button>
            )}
            <Button
              variant="outline"
              disabled={network.isFetching || busy}
              onClick={() => void network.refetch()}
            >
              <RefreshCw className={network.isFetching ? "animate-spin" : ""} />
              {network.isFetching ? "Checking…" : "Check again"}
            </Button>
            {founder && (
              <span className="text-xs text-muted-foreground">
                {here
                  ? "You are on the office Wi-Fi now."
                  : "You are not on the office Wi-Fi now, and you don't need to be."}
              </span>
            )}
          </div>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {text(failure)}
            </p>
          )}
          {founder && (
            <details className="border-t pt-3 text-sm">
              <summary className="cursor-pointer font-semibold">
                Set the office address without being there
              </summary>
              <form
                className="mt-3 space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  manual.mutate();
                }}
              >
                <Label htmlFor="office-address">Office public IP address</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    id="office-address"
                    className="min-w-0 flex-1 basis-56"
                    value={address}
                    required
                    maxLength={64}
                    autoComplete="off"
                    placeholder="Example: 122.160.10.25"
                    onChange={(event) => setAddress(event.target.value)}
                  />
                  <Button type="submit" variant="outline" disabled={busy || !address.trim()}>
                    {manual.isPending ? "Saving…" : "Save address"}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Someone at the office can find it by searching "what is my IP" on the office Wi-Fi.
                </p>
              </form>
            </details>
          )}
          {founder && past.length > 0 && (
            <details className="border-t pt-3 text-sm">
              <summary className="flex cursor-pointer items-center gap-2 font-semibold">
                <History className="size-4" /> Previous networks ({past.length})
              </summary>
              <ul className="mt-2 divide-y">
                {past.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span className="min-w-0">
                      <span className="block break-all">{shown(entry)}</span>
                      <span className="text-xs text-muted-foreground">{origin(entry)}</span>
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || !entry.id}
                      onClick={() => entry.id && reuse.mutate(entry.id)}
                    >
                      Use again
                    </Button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {founder && !data.shared && (
            <p className="rounded-lg bg-muted p-3 text-xs leading-relaxed">
              Run ops/workspace-shared-office-network.sql in Supabase to keep previous networks and
              to recognise IPv4 and IPv6 devices together. Until then only one address is stored.
            </p>
          )}
        </>
      )}
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {connected ? "Replace the office Wi-Fi for everyone?" : "Connect this as the office Wi-Fi?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Continue only if this device is on the office Wi-Fi with VPN and mobile data off.
              Attendance for the whole team will use this connection, and your name is saved with
              the change.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => enroll.mutate()}>
              {connected ? "Replace with this Wi-Fi" : "Connect this Wi-Fi"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
