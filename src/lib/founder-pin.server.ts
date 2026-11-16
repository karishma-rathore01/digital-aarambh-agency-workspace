// Server-only Founder PIN logic. Never log or return the PIN or its hash.
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { hashPin, isValidPin, verifyPinHash } from "./pin-crypto";

export type PinContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
  claims: { session_id?: unknown };
};

export type FounderPinStatus =
  | { role: "member" }
  | { role: "founder"; hasPin: boolean; verified: boolean; lockedUntil: string | null };

export type VerifyPinResult =
  | { ok: true }
  | { ok: false; attemptsLeft: number; lockedUntil: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// PIN tables and functions are reachable only with the service role (no anon/authenticated grants).
const pinDb = () => supabaseAdmin as unknown as SupabaseClient;

function pepper(): string {
  const value = process.env["FOUNDER_PIN_PEPPER"];
  if (!value || value.length < 32) throw new Error("Founder PIN is not configured on the server.");
  return value;
}

function sessionIdOf(ctx: PinContext): string {
  const id = ctx.claims?.session_id;
  if (typeof id !== "string" || !UUID.test(id)) {
    throw new Error("This sign-in can't be verified. Please sign in again.");
  }
  return id;
}

// Role check runs as the signed-in user (RLS: users can read only their own role row).
async function isFounder(ctx: PinContext): Promise<boolean> {
  const { data, error } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (error) throw new Error("Could not check your role.");
  return data?.role === "founder";
}

async function requireFounder(ctx: PinContext) {
  if (!(await isFounder(ctx))) throw new Error("Forbidden: Founder access only.");
}

function fail(step: string): never {
  // Log only the step name, never inputs or rows.
  console.error(`[founder-pin] ${step} failed`);
  throw new Error("Founder PIN service is unavailable. Please try again.");
}

export async function loadFounderPinStatus(ctx: PinContext): Promise<FounderPinStatus> {
  if (!(await isFounder(ctx))) return { role: "member" };
  const { data, error } = await pinDb().rpc("founder_pin_status", {
    _user_id: ctx.userId,
    _session_id: sessionIdOf(ctx),
  });
  if (error) fail("status");
  const row = (Array.isArray(data) ? data[0] : data) as
    | { has_pin: boolean; verified: boolean; locked_until_at: string | null }
    | undefined;
  return {
    role: "founder",
    hasPin: Boolean(row?.has_pin),
    verified: Boolean(row?.verified),
    lockedUntil: row?.locked_until_at ?? null,
  };
}

export async function createFounderPin(ctx: PinContext, pin: string, confirm: string) {
  await requireFounder(ctx);
  if (!isValidPin(pin) || pin !== confirm) throw new Error("PINs must be 4 digits and match.");
  const sessionId = sessionIdOf(ctx);
  const pinHash = await hashPin(pin, pepper());
  const { data, error } = await pinDb().rpc("founder_pin_create", {
    _user_id: ctx.userId,
    _pin_hash: pinHash,
    _session_id: sessionId,
  });
  if (error) fail("create");
  if (data !== true) throw new Error("A PIN is already set for this account.");
  return { ok: true as const };
}

export async function checkFounderPin(ctx: PinContext, pin: string): Promise<VerifyPinResult> {
  await requireFounder(ctx);
  const sessionId = sessionIdOf(ctx);
  const secret = pepper();
  // Atomically counts this attempt (and locks at the limit) before comparing.
  const { data, error } = await pinDb().rpc("founder_pin_claim_attempt", { _user_id: ctx.userId });
  if (error) fail("claim");
  const row = (Array.isArray(data) ? data[0] : data) as
    | { result: string; stored_hash: string | null; attempts_left: number; locked_until_at: string | null }
    | undefined;
  if (!row || row.result === "missing") throw new Error("No PIN is set for this account yet.");
  if (row.result === "locked" || !row.stored_hash) {
    return { ok: false, attemptsLeft: 0, lockedUntil: row.locked_until_at };
  }
  const match = await verifyPinHash(pin, row.stored_hash, secret);
  if (!match) return { ok: false, attemptsLeft: row.attempts_left, lockedUntil: row.locked_until_at };
  const { error: markError } = await pinDb().rpc("founder_pin_mark_verified", {
    _user_id: ctx.userId,
    _session_id: sessionId,
  });
  if (markError) fail("mark");
  return { ok: true };
}

/** Extends the 15-minute window. Returns false when the PIN must be entered again. */
export async function touchFounderPin(ctx: PinContext): Promise<boolean> {
  if (!(await isFounder(ctx))) return true;
  const { data, error } = await pinDb().rpc("founder_pin_touch", {
    _user_id: ctx.userId,
    _session_id: sessionIdOf(ctx),
  });
  if (error) fail("touch");
  return data === true;
}

/** Gate for Founder-only server functions: Founder role + PIN verified in this login session. */
export async function assertFounderPinSession(ctx: PinContext) {
  await requireFounder(ctx);
  const active = await touchFounderPin(ctx);
  if (!active) throw new Error("Founder PIN verification required.");
}
