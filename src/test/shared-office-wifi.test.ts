import { createHmac, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PinContext } from "@/lib/founder-pin.server";

const api = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), pin: vi.fn(), pinStatus: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: api.from, rpc: api.rpc },
}));
vi.mock("@/lib/founder-pin.server", () => ({
  assertFounderPinSession: api.pin,
  loadFounderPinStatus: api.pinStatus,
}));
import {
  newOfficeChallenge,
  officeClock,
  officeNetworkSetup,
  restoreOfficeAddress,
  setOfficeAddress,
} from "@/lib/workspace-mvp.server";
import { publicOfficeAddress } from "@/lib/office-network.server";

const KEY = "test-only-verifier-key-with-32-characters";
const ctx = (role: "founder" | "member") =>
  ({
    userId: role,
    claims: { session_id: "9b922878-f8bf-4d82-80c9-dc40d2038bde" },
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role }, error: null }) }) }),
      }),
    },
  }) as unknown as PinContext;

/** Signs a proof exactly as the Cloudflare Worker does. */
function workerProof(challenge: string, ip: string) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({ challenge, ip, nonce: randomUUID(), issuedAt: now, expiresAt: now + 30 }),
  ).toString("base64url");
  return `${payload}.${createHmac("sha256", KEY).update(payload).digest("base64url")}`;
}

type Row = { id: string; public_ip: string; active: boolean };
let rows: Row[];
let addressError: { code: string } | null;
let original: string | null;
const upsert = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  process.env["OFFICE_VERIFIER_KEY"] = KEY;
  rows = [
    { id: "a", public_ip: "2401:4900:1:2::", active: true },
    { id: "b", public_ip: "122.160.10.25", active: true },
    { id: "c", public_ip: "106.215.80.4", active: false },
  ];
  addressError = null;
  original = null;
  api.pinStatus.mockResolvedValue({ role: "founder", verified: true });
  upsert.mockResolvedValue({ error: null });
  api.rpc.mockImplementation((name: string) =>
    name === "workspace_office_clock"
      ? {
          maybeSingle: async () => ({
            data: { status: "present", clock_in_at: "2026-12-22T04:00:00Z", clock_out_at: null },
            error: null,
          }),
        }
      : Promise.resolve({ error: addressError }),
  );
  api.from.mockImplementation((table: string) => {
    if (table === "workspace_office_proof_uses") return { insert: async () => ({ error: null }) };
    const q = {
      select: () => q,
      eq: () => q,
      order: () => q,
      upsert,
      in: async () => ({ data: [], error: null }),
      limit: async () => ({
        data: rows.map((r) => ({ ...r, source: "wifi", registered_by: null, registered_at: "" })),
        error: addressError,
      }),
      maybeSingle: async () => ({
        data: table === "workspace_office_network" && original ? { public_ip: original } : null,
        error: null,
      }),
    };
    return q;
  });
});

const clock = async (ip: string, action: "in" | "out" = "in") =>
  officeClock(
    ctx("member"),
    action,
    workerProof(await newOfficeChallenge(ctx("member"), action), ip),
  );
const clockCalls = () => api.rpc.mock.calls.filter(([name]) => name === "workspace_office_clock");

describe("shared office Wi-Fi", () => {
  it("lets members clock over either the office IPv4 or IPv6 connection", async () => {
    expect((await clock("122.160.10.25")).network).toBe("verified");
    expect((await clock("2401:4900:1:2:aaaa::9", "out")).network).toBe("verified");
    expect(clockCalls()).toHaveLength(2);
  });

  it("never clocks a member from home, or from a replaced network", async () => {
    expect((await clock("49.36.1.1")).network).toBe("off_network");
    expect((await clock("106.215.80.4", "out")).network).toBe("off_network");
    expect(clockCalls()).toHaveLength(0);
  });

  it("never clocks a Founder", async () => {
    await expect(officeClock(ctx("founder"), "in")).rejects.toThrow("Only active team members");
    expect(clockCalls()).toHaveLength(0);
  });

  it("lets any member connect the current Wi-Fi for the whole team, without seeing addresses", async () => {
    const proof = workerProof(await newOfficeChallenge(ctx("member"), "enroll"), "122.160.99.1");
    const view = await officeNetworkSetup(ctx("member"), true, proof);
    expect(api.rpc).toHaveBeenCalledWith("workspace_register_office_address", {
      p_ip: "122.160.99.1",
      p_user: "member",
      p_source: "wifi",
    });
    expect(view.addresses).toHaveLength(2);
    expect(view.addresses.every((entry) => entry.address === null && entry.id === null)).toBe(true);
  });

  it("does not accept a proof issued for a different action", async () => {
    const proof = workerProof(await newOfficeChallenge(ctx("member"), "status"), "122.160.99.1");
    await expect(officeNetworkSetup(ctx("member"), true, proof)).rejects.toThrow(
      "could not be verified",
    );
  });

  it("lets only the Founder set or restore an address remotely", async () => {
    await setOfficeAddress(ctx("founder"), " 122.160.10.99 ");
    expect(api.rpc).toHaveBeenLastCalledWith(
      "workspace_register_office_address",
      expect.objectContaining({ p_ip: "122.160.10.99", p_source: "manual" }),
    );
    await restoreOfficeAddress(ctx("founder"), "c");
    expect(api.rpc).toHaveBeenLastCalledWith(
      "workspace_register_office_address",
      expect.objectContaining({ p_ip: "106.215.80.4", p_source: "restored" }),
    );
    expect(api.pin).toHaveBeenCalledTimes(2);
    await expect(setOfficeAddress(ctx("member"), "122.160.10.99")).rejects.toThrow("access");
    await expect(restoreOfficeAddress(ctx("member"), "c")).rejects.toThrow("access");
  });

  it("rejects router addresses typed by mistake", () => {
    for (const ip of ["192.168.1.1", "10.0.0.1", "172.20.0.1", "100.64.0.1", "127.0.0.1", "fe80::1", "office"])
      expect(publicOfficeAddress(ip)).toBeUndefined();
    expect(publicOfficeAddress("2401:4900:1:2:3:4:5:6")).toBe("2401:4900:1:2::");
  });

  it("keeps working on the original table before the SQL upgrade is applied", async () => {
    addressError = { code: "PGRST205" };
    original = "122.160.10.25/32";
    expect((await clock("122.160.10.25")).network).toBe("verified");
    addressError = { code: "PGRST202" };
    await setOfficeAddress(ctx("founder"), "122.160.10.77");
    expect(upsert).toHaveBeenCalledWith(
      { singleton: true, public_ip: "122.160.10.77" },
      { onConflict: "singleton" },
    );
  });
});
