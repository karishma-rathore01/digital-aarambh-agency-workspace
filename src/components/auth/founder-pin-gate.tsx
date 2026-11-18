import { WorkspaceRole } from "@/components/workspace/workspace-role";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { AuthCard } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSignOut } from "@/hooks/use-sign-out";
import {
  getFounderPinStatus,
  setFounderPin,
  touchFounderPinSession,
  verifyFounderPin,
} from "@/lib/founder-pin.functions";

const STATUS_KEY = ["founder-pin-status"] as const;
const IDLE_MS = 15 * 60 * 1000;
const HEARTBEAT_MS = 60 * 1000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

/**
 * Shows Set PIN / Enter PIN to Founders before the workspace renders. Members pass straight through.
 * This is only the screen: the server refuses Founder-only data until the PIN is verified.
 */
export function FounderPinGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const fetchStatus = useServerFn(getFounderPinStatus);
  const status = useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => fetchStatus(),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const data = status.data;
  const isFounder = data?.role === "founder";
  const unlocked = data?.role === "member" || (isFounder && data.verified);

  // When a Founder gets locked again, drop any cached workspace data.
  const wasUnlocked = useRef(false);
  useEffect(() => {
    if (wasUnlocked.current && !unlocked) {
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== STATUS_KEY[0] });
    }
    wasUnlocked.current = Boolean(unlocked);
  }, [unlocked, queryClient]);

  useActivityHeartbeat(Boolean(isFounder && unlocked), () =>
    queryClient.invalidateQueries({ queryKey: STATUS_KEY }),
  );

  if (status.isPending) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading" />
      </div>
    );
  }

  if (status.isError || !data) {
    return <PinUnavailable onRetry={() => status.refetch()} />;
  }

  if (data.role === "founder" && !data.verified) {
    return data.hasPin ? <EnterPin lockedUntil={data.lockedUntil} /> : <SetPin />;
  }

  return <WorkspaceRole.Provider value={data.role}>{children}</WorkspaceRole.Provider>;
}

function useActivityHeartbeat(enabled: boolean, onExpired: () => void) {
  const touch = useServerFn(touchFounderPinSession);
  const expiredRef = useRef(onExpired);
  expiredRef.current = onExpired;

  useEffect(() => {
    if (!enabled) return;
    let lastActivity = Date.now();
    let lastTouch = Date.now();
    const mark = () => {
      lastActivity = Date.now();
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const id = window.setInterval(async () => {
      const now = Date.now();
      if (now - lastActivity >= IDLE_MS) {
        expiredRef.current();
        return;
      }
      if (lastActivity > lastTouch) {
        lastTouch = now;
        try {
          const res = await touch();
          if (!res.active) expiredRef.current();
        } catch {
          expiredRef.current();
        }
      }
    }, HEARTBEAT_MS);
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, mark));
      window.clearInterval(id);
    };
  }, [enabled, touch]);
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, "").slice(0, 4);
}

function PinInput({
  id,
  value,
  onChange,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <Input
      id={id}
      type="password"
      inputMode="numeric"
      autoComplete="off"
      pattern="\d{4}"
      maxLength={4}
      required
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(digitsOnly(e.target.value))}
      className="text-center text-2xl tracking-[0.6em]"
    />
  );
}

function SignOutLink() {
  const signOut = useSignOut();
  return (
    <p className="mt-6 text-center text-sm">
      <button type="button" onClick={signOut} className="font-medium text-primary hover:underline">
        Not you? Sign out
      </button>
    </p>
  );
}

function errorText(err: unknown) {
  return err instanceof Error && err.message
    ? err.message
    : "Something went wrong. Please try again.";
}

function SetPin() {
  const queryClient = useQueryClient();
  const save = useServerFn(setFounderPin);
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (pin.length !== 4) return setError("Your PIN must be 4 digits.");
    if (pin !== confirm) return setError("The two PINs don't match.");
    setBusy(true);
    try {
      await save({ data: { pin, confirm } });
      await queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      setPin("");
      setConfirm("");
    }
  }

  return (
    <AuthCard
      title="Set your Founder PIN"
      subtitle="Choose a 4-digit PIN. You'll enter it each time you sign in."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="pin">PIN</Label>
          <PinInput id="pin" value={pin} onChange={setPin} autoFocus />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-pin">Confirm PIN</Label>
          <PinInput id="confirm-pin" value={confirm} onChange={setConfirm} />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Saving…" : "Set PIN"}
        </Button>
      </form>
      <SignOutLink />
    </AuthCard>
  );
}

function EnterPin({ lockedUntil: initialLock }: { lockedUntil: string | null }) {
  const queryClient = useQueryClient();
  const verify = useServerFn(verifyFounderPin);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<string | null>(initialLock);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => setLockedUntil(initialLock), [initialLock]);
  useEffect(() => {
    if (!lockedUntil) return;
    const id = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(id);
  }, [lockedUntil]);

  const locked = lockedUntil !== null && new Date(lockedUntil).getTime() > now;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pin.length !== 4 || locked) return;
    setBusy(true);
    setError(null);
    try {
      const res = await verify({ data: { pin } });
      if (res.ok) {
        await queryClient.invalidateQueries({ queryKey: STATUS_KEY });
        return;
      }
      if (res.lockedUntil && new Date(res.lockedUntil).getTime() > Date.now()) {
        setLockedUntil(res.lockedUntil);
        setNow(Date.now());
      } else {
        setError(
          `Incorrect PIN. ${res.attemptsLeft} ${res.attemptsLeft === 1 ? "attempt" : "attempts"} left.`,
        );
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      setPin("");
    }
  }

  return (
    <AuthCard title="Enter your Founder PIN" subtitle="Confirm it's you to open the workspace.">
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="pin">PIN</Label>
          <PinInput id="pin" value={pin} onChange={setPin} autoFocus />
        </div>
        {locked && lockedUntil ? (
          <p className="text-sm text-destructive">
            Too many wrong attempts. Try again after {format(new Date(lockedUntil), "h:mm a")}.
          </p>
        ) : (
          error && <p className="text-sm text-destructive">{error}</p>
        )}
        <Button type="submit" className="w-full" disabled={busy || locked}>
          {busy ? "Checking…" : "Unlock workspace"}
        </Button>
      </form>
      <SignOutLink />
    </AuthCard>
  );
}

function PinUnavailable({ onRetry }: { onRetry: () => void }) {
  return (
    <AuthCard
      title="We couldn't check your access"
      subtitle="The workspace stays locked until this works."
    >
      <Button className="w-full" onClick={onRetry}>
        Try again
      </Button>
      <SignOutLink />
    </AuthCard>
  );
}
