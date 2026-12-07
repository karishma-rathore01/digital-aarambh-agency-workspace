import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Read-only integration. Credentials must be server-side Lovable secrets.
// The supplied project's URL alone does not authorize any access.
const INTERN_PROJECT_ID = "zvjhmktheomgmvdhvvbs";

function internClient(): SupabaseClient {
  const url = process.env.INTERN_SUPABASE_URL;
  const key = process.env.INTERN_SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error("INTERN_DIAG:URL_NOT_AVAILABLE_TO_SERVER");
  if (!key) throw new Error("INTERN_DIAG:KEY_NOT_AVAILABLE_TO_SERVER");
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("INTERN_DIAG:INVALID_PROJECT_URL"); }
  if (parsed.protocol !== "https:" || parsed.hostname !== `${INTERN_PROJECT_ID}.supabase.co` || (parsed.pathname !== "/" && parsed.pathname !== ""))
    throw new Error("INTERN_DIAG:INVALID_PROJECT_URL");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input, init) => {
      // Supabase's new sb_secret_* keys must not be sent as Bearer tokens.
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_secret_") && headers.get("Authorization") === `Bearer ${key}`)
        headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers, cache: "no-store" });
    } },
  });
}

function indiaToday(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export async function readInternOverview() {
  const intern = internClient();
  const [internProfiles, internDetails, attendance, assignments, agencyRoles, agencyProfiles] = await Promise.all([
    intern.from("profiles").select("id,full_name,email,account_status").eq("role", "intern").order("full_name").limit(1000),
    intern.from("intern_details").select("user_id,department,internship_position").limit(1000),
    intern.from("attendance").select("intern_id,attendance_status").eq("attendance_date", indiaToday()).limit(1000),
    intern.from("task_assignments").select("intern_id,status").limit(5000),
    supabaseAdmin.from("user_roles").select("user_id").eq("role", "member").limit(1000),
    supabaseAdmin.from("profiles").select("id,full_name,email").limit(1000),
  ]);
  const results = [internProfiles, internDetails, attendance, assignments, agencyRoles, agencyProfiles];
  const names = ["INTERN_PROFILES", "INTERN_DETAILS", "INTERN_ATTENDANCE", "INTERN_ASSIGNMENTS", "AGENCY_ROLES", "AGENCY_PROFILES"];
  const failedIndex = results.findIndex(r => r.error);
  if (failedIndex !== -1) {
    const error = results[failedIndex].error;
    // Expose only a fixed category, never SQL text, credentials or returned data.
    const kind = error?.code === "42P01" || error?.code === "42703" ? "SCHEMA"
      : error?.code === "42501" || error?.code === "PGRST301" || error?.code === "PGRST302" ? "PERMISSION"
      : error?.code === "PGRST000" || error?.code === "PGRST001" ? "CONNECTION"
      : "QUERY";
    throw new Error(`INTERN_DIAG:${names[failedIndex]}_${kind}_FAILED`);
  }
  const details = new Map((internDetails.data ?? []).map(r => [r.user_id, r]));
  const present = new Set((attendance.data ?? []).filter(r =>
    ["Present", "Late", "Half-Day"].includes(r.attendance_status)).map(r => r.intern_id));
  const taskCount = new Map<string, number>();
  for (const assignment of assignments.data ?? []) {
    if (assignment.status !== "Approved")
      taskCount.set(assignment.intern_id, (taskCount.get(assignment.intern_id) ?? 0) + 1);
  }
  const internPeople = (internProfiles.data ?? []).map(r => ({
    id: r.id, name: r.full_name, email: r.email, source: "intern" as const,
    department: details.get(r.id)?.department ?? details.get(r.id)?.internship_position ?? "—",
    status: r.account_status, presentToday: present.has(r.id), openTasks: taskCount.get(r.id) ?? 0,
  }));
  const agencyMembers = new Set((agencyRoles.data ?? []).map(r => r.user_id));
  const agencyPeople = (agencyProfiles.data ?? []).filter(r => agencyMembers.has(r.id)).map(r => ({
    id: r.id, name: r.full_name?.trim() || r.email || "Unnamed member", email: r.email ?? "",
    source: "agency" as const, department: "Agency member", status: "—", presentToday: null, openTasks: null,
  }));
  // These are separate auth projects. Same UUID isn't reliable evidence of a linked identity.
  // No cross-project writes or automatic identity merges are performed.
  return { date: indiaToday(), agencyCount: agencyPeople.length, internCount: internPeople.length,
    people: [...agencyPeople, ...internPeople] };
}
