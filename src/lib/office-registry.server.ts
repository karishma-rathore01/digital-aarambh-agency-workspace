// Server only. Shared office addresses: one active IPv4 and one active IPv6, plus history.
// Falls back to the original single-address table until
// ops/workspace-shared-office-network.sql has been applied.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { officeNetworkFingerprint } from "./office-network.server";
import type { OfficeAddressSource } from "./workspace-mvp";

const db = () => supabaseAdmin as unknown as SupabaseClient;

export type OfficeAddressRow = {
  id: string | null;
  ip: string;
  active: boolean;
  source: OfficeAddressSource | null;
  registeredBy: string | null;
  registeredAt: string | null;
};

const missing = (code?: string) =>
  code !== undefined && ["42P01", "42883", "PGRST202", "PGRST205"].includes(code);
const bare = (value: unknown) => String(value).split("/")[0] ?? "";

function failed(operation: string): never {
  console.error(`[office-network] ${operation} failed`);
  throw new Error("The office Wi-Fi record could not be read or saved. Try again in a moment.");
}

async function readOriginal(): Promise<OfficeAddressRow[]> {
  const { data, error } = await db()
    .from("workspace_office_network")
    .select("public_ip")
    .eq("singleton", true)
    .maybeSingle();
  if (error) failed("load original network");
  if (!data) return [];
  return [
    {
      id: null,
      ip: bare(data.public_ip),
      active: true,
      source: null,
      registeredBy: null,
      registeredAt: null,
    },
  ];
}

export async function readOfficeAddresses(): Promise<{
  shared: boolean;
  rows: OfficeAddressRow[];
}> {
  const { data, error } = await db()
    .from("workspace_office_addresses")
    .select("id,public_ip,active,source,registered_by,registered_at")
    .order("active", { ascending: false })
    .order("registered_at", { ascending: false })
    .limit(20);
  if (missing(error?.code)) return { shared: false, rows: await readOriginal() };
  if (error) failed("load office addresses");
  return {
    shared: true,
    rows: data.map((row) => ({
      id: row.id as string,
      ip: bare(row.public_ip),
      active: row.active as boolean,
      source: row.source as OfficeAddressSource,
      registeredBy: row.registered_by as string | null,
      registeredAt: row.registered_at as string,
    })),
  };
}

export async function registerOfficeAddress(
  ip: string,
  userId: string,
  source: OfficeAddressSource,
) {
  const { error } = await db().rpc("workspace_register_office_address", {
    p_ip: ip,
    p_user: userId,
    p_source: source,
  });
  if (missing(error?.code)) {
    const original = await db()
      .from("workspace_office_network")
      .upsert({ singleton: true, public_ip: ip }, { onConflict: "singleton" });
    if (original.error) failed("register original network");
    return;
  }
  if (error) failed("register office address");
}

/** Compares a verified visitor network with every active office address. */
export function matchOfficeNetwork(rows: OfficeAddressRow[], candidate?: string) {
  const active = rows.filter((row) => row.active);
  if (!active.length) return "not_configured" as const;
  return candidate && active.some((row) => officeNetworkFingerprint(row.ip) === candidate)
    ? ("verified" as const)
    : ("off_network" as const);
}
