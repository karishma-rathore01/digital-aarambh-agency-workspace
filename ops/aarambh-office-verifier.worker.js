// Cloudflare Worker: direct browser -> Cloudflare edge only. No attendance database writes.
const APP_ORIGIN = "https://aarambh-agency-haven.lovable.app";
function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function sign(text, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return encode(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", "Vary": "Origin" };
    if (origin === APP_ORIGIN) Object.assign(headers, {
      "Access-Control-Allow-Origin": APP_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    const respond = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
    if (typeof env.OFFICE_VERIFIER_KEY !== "string" || env.OFFICE_VERIFIER_KEY.length < 32)
      return respond({ status: "key-not-configured" }, 503);
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/")
      return respond({ service: "aarambh-office-verifier", status: "ready-for-integration" });
    if (origin !== APP_ORIGIN) return respond({ error: "origin-not-allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST" || url.pathname !== "/proof")
      return respond({ error: "not-found" }, 404);
    if (!request.cf?.colo || request.headers.has("CF-Worker"))
      return respond({ error: "network-unverified" }, 403);
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip || ip.length > 64 || ip.includes(","))
      return respond({ error: "network-unverified" }, 403);
    let input;
    try {
      if (Number(request.headers.get("content-length") || "0") > 4096) throw new Error();
      input = await request.json();
    } catch { return respond({ error: "invalid-request" }, 400); }
    if (typeof input?.challenge !== "string" || input.challenge.length > 2048 ||
        !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(input.challenge))
      return respond({ error: "invalid-challenge" }, 400);
    const now = Math.floor(Date.now() / 1000);
    const payload = encode(new TextEncoder().encode(JSON.stringify({
      challenge: input.challenge, ip, nonce: crypto.randomUUID(),
      issuedAt: now, expiresAt: now + 30,
    })));
    return respond({ proof: `${payload}.${await sign(payload, env.OFFICE_VERIFIER_KEY)}`, expiresIn: 30 });
  },
};
