// Founder PIN hashing. Pure Web Crypto so it runs on the server runtime (workerd).
// The pepper is a server-only secret passed in by the caller; this module never reads env.
// Format: pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>

const ITERATIONS = 100_000; // workerd's PBKDF2 ceiling
const SALT_BYTES = 16;
const HASH_BITS = 256;
const PIN_PATTERN = /^\d{4}$/;

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && PIN_PATTERN.test(pin);
}

function toB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(value: string): Uint8Array {
  const s = atob(value);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function assertPepper(pepper: string) {
  if (typeof pepper !== "string" || pepper.length < 32) {
    throw new Error("Founder PIN secret is not configured.");
  }
}

async function derive(pin: string, pepper: string, salt: Uint8Array, iterations: number) {
  const enc = new TextEncoder();
  const hmacKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const peppered = await crypto.subtle.sign("HMAC", hmacKey, enc.encode(pin));
  const baseKey = await crypto.subtle.importKey("raw", peppered, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    baseKey,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

export async function hashPin(pin: string, pepper: string): Promise<string> {
  if (!isValidPin(pin)) throw new Error("PIN must be exactly 4 digits.");
  assertPepper(pepper);
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(pin, pepper, salt, ITERATIONS);
  return `pbkdf2-sha256$${ITERATIONS}$${toB64(salt)}$${toB64(hash)}`;
}

export async function verifyPinHash(pin: string, stored: string, pepper: string): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  assertPepper(pepper);
  const [scheme, iterText, saltText, hashText, ...rest] = stored.split("$");
  if (scheme !== "pbkdf2-sha256" || !iterText || !saltText || !hashText || rest.length) return false;
  const iterations = Number(iterText);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS) return false;
  const expected = fromB64(hashText);
  const actual = await derive(pin, pepper, fromB64(saltText), iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= (actual[i] ?? 0) ^ (expected[i] ?? 0);
  return diff === 0;
}
