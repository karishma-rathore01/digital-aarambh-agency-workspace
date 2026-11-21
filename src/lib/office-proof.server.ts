// Server only. Authenticated, session-bound, single-use Cloudflare attestations.
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { PinContext } from "./founder-pin.server";
import { officeNetworkFingerprint } from "./office-network.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SupabaseClient } from "@supabase/supabase-js";

type Purpose = "status" | "enroll" | "in" | "out";
type Challenge = { user: string; session: string; purpose: Purpose; nonce: string; exp: number };
type Proof = { challenge: string; ip: string; nonce: string; issuedAt: number; expiresAt: number };
const purposes: Purpose[] = ["status", "enroll", "in", "out"];

function secret(): string {
  const value = process.env["OFFICE_VERIFIER_KEY"];
  if (!value || value.length < 32) throw new Error("Office network verifier is not configured.");
  return value;
}

function mac(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest();
}

function parseSigned(value: string): Record<string, unknown> {
  if (typeof value !== "string" || value.length > 4096) throw new Error("Network proof invalid.");
  const pieces = value.split(".");
  if (pieces.length !== 2 || !/^[a-zA-Z0-9_-]+$/.test(pieces[0]!) || !/^[a-zA-Z0-9_-]+$/.test(pieces[1]!))
    throw new Error("Network proof invalid.");
  const actual = Buffer.from(pieces[1]!, "base64url");
  const expected = mac(pieces[0]!);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw new Error("Network proof invalid.");
  try {
    const parsed: unknown = JSON.parse(Buffer.from(pieces[0]!, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    return parsed as Record<string, unknown>;
  } catch {
    throw new Error("Network proof invalid.");
  }
}

function session(ctx: PinContext): string {
  const id = ctx.claims?.session_id;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))
    throw new Error("Sign in again to verify office attendance.");
  return id;
}

export function issueOfficeChallenge(ctx: PinContext, purpose: Purpose): string {
  if (!purposes.includes(purpose)) throw new Error("Invalid office check.");
  const challenge: Challenge = {
    user: ctx.userId, session: session(ctx), purpose,
    nonce: randomUUID(), exp: Math.floor(Date.now() / 1000) + 45,
  };
  const payload = Buffer.from(JSON.stringify(challenge)).toString("base64url");
  return `${payload}.${mac(payload).toString("base64url")}`;
}

export async function verifyOfficeProof(ctx: PinContext, purpose: Purpose, proof: string): Promise<string> {
  const contents = parseSigned(proof) as Partial<Proof>;
  const ch = parseSigned(contents.challenge ?? "") as Partial<Challenge>;
  const now = Math.floor(Date.now() / 1000);
  if (ch.user !== ctx.userId || ch.session !== session(ctx) || ch.purpose !== purpose ||
      typeof ch.exp !== "number" || ch.exp < now || ch.exp > now + 45 ||
      typeof ch.nonce !== "string" || !/^[0-9a-f-]{36}$/i.test(ch.nonce) ||
      typeof contents.issuedAt !== "number" || typeof contents.expiresAt !== "number" ||
      contents.issuedAt > now + 5 || contents.issuedAt < now - 45 ||
      contents.expiresAt < now || contents.expiresAt > contents.issuedAt + 30 ||
      typeof contents.ip !== "string" || isIP(contents.ip) === 0 ||
      typeof contents.nonce !== "string" || !/^[0-9a-f-]{36}$/i.test(contents.nonce)) {
    throw new Error("Network verification expired or invalid. Retry from office Wi-Fi.");
  }
  const fingerprint = officeNetworkFingerprint(contents.ip);
  if (!fingerprint) throw new Error("Network verification failed.");

  // PK conflict fails closed: each signed proof can be used once across all instances.
  const { error } = await (supabaseAdmin as unknown as SupabaseClient).from("workspace_office_proof_uses")
    .insert({ nonce: contents.nonce });
  if (error) throw new Error("Network proof already used or verification storage unavailable.");
  return fingerprint;
}
