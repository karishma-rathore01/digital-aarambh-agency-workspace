import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw, Router } from "lucide-react";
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
import { getOfficeProof } from "@/lib/office-proof-client";
import {
  configureOfficeNetwork,
  createOfficeChallenge,
} from "@/lib/workspace-mvp.functions";
import { useWorkspaceRole } from "./workspace-role";

const text = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");
/**
 * The shared office Wi-Fi. Whoever connects it, Founder or member, connects it for everyone.
 * It shows only the status; addresses and names stay on the server.
 */
export function OfficeNetwork({ userId }: { userId: string }) {
  const founder = useWorkspaceRole() === "founder";
  const setup = useServerFn(configureOfficeNetwork);
  const challenge = useServerFn(createOfficeChallenge);
  const client = useQueryClient();
  const key = ["office-network", userId];
  const [confirming, setConfirming] = useState(false);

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
  const data = network.data;
  const connected = data ? data.network !== "not_configured" : false;
  const here = data?.network === "verified";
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
            {connected ? "Connected" : "Not connected"}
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
              ? "You can use the workspace from anywhere. Team members need the office Wi-Fi to clock in and clock out, so replace it only when you are at the office."
              : here
                ? "This device is on the office Wi-Fi, so you can clock in and clock out."
                : "If you are at the office and this device isn't recognised, replace the Wi-Fi here. That fixes it for the whole team."}
          </p>
          {proofProblem && !founder && (
            <p role="alert" className="text-sm text-destructive">
              {proofProblem}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={connected ? "outline" : "default"}
              disabled={enroll.isPending}
              onClick={() => setConfirming(true)}
            >
              {enroll.isPending ? "Connecting…" : connected ? "Replace Wi-Fi" : "Connect Wi-Fi"}
            </Button>
            <Button
              variant="outline"
              disabled={network.isFetching || enroll.isPending}
              onClick={() => void network.refetch()}
            >
              <RefreshCw className={network.isFetching ? "animate-spin" : ""} />
              {network.isFetching ? "Checking…" : "Check again"}
            </Button>
          </div>
          {enroll.isError && (
            <p role="alert" className="text-sm text-destructive">
              {text(enroll.error)}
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
              {connected ? "Replace Wi-Fi" : "Connect Wi-Fi"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
