import { issueOfficeChallenge, verifyOfficeProof } from "./office-proof.server";
import {
  officeNetworkFingerprint,
} from "./office-network.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  assertFounderPinSession,
  loadFounderPinStatus,
  type PinContext,
} from "./founder-pin.server";
import {
  canUpdateStatus,
  isShared,
  isSchedule,
  memberCanCreate,
  monthBounds,
  resolveAttendanceTimes,
  type AttendanceTimeEdit,
  type DeleteWorkspaceRecord,
  type Assignment,
  type Choice,
  type CreateItem,
  type Module,
  type UpdateItem,
  type TeamWork,
  type UrgentNotice,
  type WorkspaceView,
} from "./workspace-mvp";

import {
  submissionPageSize,
  type InboxInput,
  type Submission,
  type SubmissionInput,
} from "./workspace-submissions";

const db = () => supabaseAdmin as unknown as SupabaseClient;
const tables = {
  clients: "clients",
  pipeline: "workspace_leads",
  tasks: "workspace_tasks",
  calendar: "workspace_content",
  shoots: "workspace_schedule",
} as const;

function failed(operation: string): never {
  console.error(`[workspace] ${operation} failed`);
  throw new Error("Could not complete this request. Check the workspace setup or try again.");
}

async function roleFor(ctx: PinContext, module: Module | "overview", passive = false) {
  const { data, error } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (error) failed("read role");
  if (data?.role === "founder") {
    if (passive) {
      // Dashboard polling checks verification without counting as user activity.
      const pin = await loadFounderPinStatus(ctx);
      if (pin.role !== "founder" || !pin.verified)
        throw new Error("Founder PIN verification required.");
    } else {
      await assertFounderPinSession(ctx);
    }
    return "founder" as const;
  }
  if (data?.role === "member" && (module === "overview" || isShared(module)))
    return "member" as const;
  throw new Error("You don't have access to this workspace module.");
}

async function options() {
  const [clients, roles, profiles] = await Promise.all([
    supabaseAdmin
      .from("clients")
      .select("id,business_name")
      .neq("status", "archived")
      .order("business_name"),
    supabaseAdmin.from("user_roles").select("user_id"),
    supabaseAdmin.from("profiles").select("id,full_name,email").order("full_name"),
  ]);
  if (clients.error || roles.error || profiles.error) failed("load options");
  const ids = new Set(roles.data.map((row) => row.user_id));
  return {
    clients: clients.data.map((row) => ({ id: row.id, name: row.business_name })),
    people: profiles.data
      .filter((row) => ids.has(row.id))
      .map((row) => ({
        id: row.id,
        name: row.full_name?.trim() || row.email || "Unnamed user",
      })),
  };
}

async function validateWorkspaceUser(id: string) {
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("user_id", id)
    .maybeSingle();
  if (error) failed("verify assignee");
  if (!data) throw new Error("Select a user with a workspace role.");
}

async function assignedClients(id: string): Promise<Choice[]> {
  const { data, error } = await db()
    .from("clients")
    .select("id,business_name")
    .eq("assignee_id", id)
    .neq("status", "archived")
    .order("business_name");
  if (error) failed("load assigned clients");
  return data.map((row) => ({ id: row.id, name: row.business_name }));
}

async function validateAssignedClient(userId: string, clientId: string) {
  const { data, error } = await db()
    .from("clients")
    .select("id")
    .eq("id", clientId)
    .eq("assignee_id", userId)
    .neq("status", "archived")
    .maybeSingle();
  if (error) failed("verify assigned client");
  if (!data) throw new Error("Choose one of your assigned active clients.");
}

export async function listItems(
  ctx: PinContext,
  module: Module,
  month?: string,
  todayOnly = false,
): Promise<WorkspaceView> {
  const role = await roleFor(ctx, todayOnly ? "team-work" : module, todayOnly);
  const view: WorkspaceView = { role, items: [], clients: [], people: [] };
  if (module === "team-work") throw new Error("Open Team Work Dashboard from the workspace.");
  if (module === "clients") {
    let query = db()
      .from("clients")
      .select("id,business_name,category,location,status,joined_on,assignee_id");
    if (role === "member") query = query.neq("status", "archived");
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) failed("list clients");
    view.items = data.map((row) => ({
      id: row.id,
      title: row.business_name,
      detail: [row.category, row.location].filter(Boolean).join(" · "),
      status: row.status,
      date: row.joined_on,
      assignee_id: row.assignee_id,
    }));
    if (role === "founder") view.people = (await options()).people;
    return view;
  }
  if (isSchedule(module)) {
    let query = db()
      .from("workspace_schedule")
      .select("id,title,scheduled_on,starts_at,location,notes,status,client_id,assignee_id")
      .eq("kind", module);
    if (role === "member") query = query.eq("assignee_id", ctx.userId);
    const { data, error } = await query
      .order("scheduled_on", { ascending: false })
      .order("starts_at");
    if (error) failed("list schedule");
    view.items = data.map((row) => ({
      id: row.id,
      title: row.title,
      status: row.status,
      date: row.scheduled_on,
      detail: [row.starts_at ? row.starts_at.slice(0, 5) + " IST" : null, row.location, row.notes]
        .filter(Boolean)
        .join(" · "),
      client_id: row.client_id,
      assignee_id: row.assignee_id,
    }));
    if (role === "founder") Object.assign(view, await options());
    else view.clients = await assignedClients(ctx.userId);
    return view;
  }
  if (module === "attendance") {
    let query = db()
      .from("workspace_attendance")
      .select("id,member_id,work_date,status,notes,clock_in_at,clock_out_at");
    if (role === "member") query = query.eq("member_id", ctx.userId);
    if (todayOnly) query = query.eq("work_date", indiaDay.format(new Date()));
    else if (month) {
      const [start, end] = monthBounds(month);
      query = query.gte("work_date", start).lt("work_date", end);
    }
    const { data, error } = await query.order("work_date", { ascending: false });
    if (error) failed("list attendance");
    view.items = data.map((row) => ({
      id: row.id,
      title: "Attendance record",
      date: row.work_date,
      assignee_id: row.member_id,
      status: row.status,
      detail: row.notes,
      clock_in_at: row.clock_in_at,
      clock_out_at: row.clock_out_at,
    }));
    if (role === "founder") view.people = (await options()).people;
    return view;
  }
  if (module === "team") {
    const [roles, profiles] = await Promise.all([
      supabaseAdmin.from("user_roles").select("user_id,role"),
      supabaseAdmin.from("profiles").select("id,email,full_name").order("full_name"),
    ]);
    if (roles.error || profiles.error) failed("list team");
    const byId = new Map(roles.data.map((row) => [row.user_id, row.role]));
    view.items = profiles.data
      .filter((row) => byId.has(row.id))
      .map((row) => ({
        id: row.id,
        title: row.full_name?.trim() || row.email || "Unnamed user",
        detail: row.email,
        status: byId.get(row.id) ?? "unknown",
      }));
    return view;
  }
  if (module === "pipeline") {
    let query = db().from(tables.pipeline).select("id,title,contact,stage,follow_up,assignee_id");
    if (role === "member") query = query.eq("assignee_id", ctx.userId);
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) failed("list pipeline");
    view.items = data.map((row) => ({
      id: row.id,
      title: row.title,
      detail: row.contact,
      status: row.stage,
      date: row.follow_up,
      assignee_id: row.assignee_id,
    }));
    if (role === "founder") view.people = (await options()).people;
    return view;
  }
  const isTask = module === "tasks";
  const columns = isTask
    ? "id,title,client_id,assignee_id,due_on,status"
    : "id,title,client_id,assignee_id,scheduled_on,channel,status,is_graphic";
  let query = db().from(tables[module]).select(columns);
  if (role === "member") query = query.eq("assignee_id", ctx.userId);
  if (!isTask && month) {
    const [start, end] = monthBounds(month);
    query = query.gte("scheduled_on", start).lt("scheduled_on", end);
  }
  const { data, error } = await query.order(isTask ? "due_on" : "scheduled_on").order("created_at");
  if (error) failed("list assigned work");
  const assigned = data as unknown as Array<{
    id: string;
    title: string;
    status: string;
    client_id: string | null;
    assignee_id: string | null;
    due_on?: string | null;
    scheduled_on?: string;
    channel?: string;
    is_graphic?: boolean;
  }>;
  view.items = assigned.map((row) => ({
    id: row.id,
    title: row.title,
    detail: row.channel ?? null,
    is_graphic: row.is_graphic ?? false,
    status: row.status,
    date: (isTask ? row.due_on : row.scheduled_on) ?? null,
    client_id: row.client_id,
    assignee_id: row.assignee_id,
  }));
  if (role === "founder") Object.assign(view, await options());
  else {
    const ids = [
      ...new Set(
        view.items.map((item) => item.client_id).filter((value): value is string => Boolean(value)),
      ),
    ];
    if (ids.length) {
      const { data: clients, error: clientError } = await supabaseAdmin
        .from("clients")
        .select("id,business_name")
        .in("id", ids);
      if (clientError) failed("load assigned client names");
      view.clients = clients.map((row): Choice => ({ id: row.id, name: row.business_name }));
    }
    const owned = await assignedClients(ctx.userId);
    view.clients = [
      ...new Map([...view.clients, ...owned].map((entry) => [entry.id, entry])).values(),
    ];
  }
  return view;
}

export async function createItem(ctx: PinContext, input: CreateItem) {
  const role = await roleFor(ctx, input.module);
  if (role === "member" && !memberCanCreate(input.module))
    throw new Error("Only a Founder can do this.");
  if (input.module === "team") {
    const { data: profile, error } = await supabaseAdmin
      .from("profiles")
      .select("id,email")
      .eq("email", input.email.toLowerCase())
      .maybeSingle();
    if (error) failed("find team account");
    if (!profile) throw new Error("Create this account in Supabase Authentication first.");
    const { error: insertError } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: profile.id, role: "member" });
    if (insertError?.code === "23505")
      throw new Error("This account already has a workspace role.");
    if (insertError) failed("enable team account");
    return;
  }
  if (input.module === "attendance") {
    await validateWorkspaceUser(input.member_id);
    const { error } = await db()
      .from("workspace_attendance")
      .upsert(
        {
          member_id: input.member_id,
          work_date: input.work_date,
          status: input.status,
          notes: input.notes ?? null,
          recorded_by: ctx.userId,
          recorded_at: new Date().toISOString(),
        },
        { onConflict: "member_id,work_date" },
      );
    if (error) failed("save attendance");
    return;
  }
  const assignee_id = role === "member" ? ctx.userId : (input.assignee_id ?? null);
  if (role === "founder" && assignee_id) await validateWorkspaceUser(assignee_id);
  if (role === "member" && "client_id" in input && input.client_id) {
    await validateAssignedClient(ctx.userId, input.client_id);
  }
  // Client Notes in the creation form use the shared Client Information field,
  // not the existing Founder-only notes column.
  if (input.module === "clients" && input.client_information) {
    const client_information = input.client_information;
    const clientFields = Object.fromEntries(
      Object.entries(input).filter(
        ([key, value]) =>
          key !== "module" && key !== "client_information" && key !== "assignee_id" && value !== undefined,
      ),
    );
    const { data: created, error: createError } = await db()
      .from("clients")
      .insert({
        ...clientFields,
        assignee_id,
      })
      .select("id")
      .single();
    if (createError || !created) failed("create client");
    const { error: informationError } = await db()
      .from("workspace_client_notes")
      .insert({ client_id: created.id, info: client_information });
    if (informationError) {
      // Avoid leaving a new client behind when its supplied notes could not save.
      const { error: rollbackError } = await db()
        .from("clients")
        .delete()
        .eq("id", created.id);
      if (rollbackError) console.error("[workspace] client creation rollback failed");
      failed("save new client information");
    }
    return;
  }
  const fields = Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]) =>
        key !== "module" && key !== "assignee_id" && key !== "client_information" && value !== undefined,
    ),
  );
  const { error } = await db()
    .from(tables[input.module])
    .insert({
      ...fields,
      assignee_id,
      ...(isSchedule(input.module) ? { kind: input.module } : {}),
    });
  if (error) failed("create item");
}

export async function assignItem(ctx: PinContext, input: Assignment) {
  // Do not use member-readable module access to authorize reassignment.
  await roleFor(ctx, "team");
  if (input.assignee_id) await validateWorkspaceUser(input.assignee_id);
  const { data, error } = await db()
    .from(tables[input.module])
    .update({ assignee_id: input.assignee_id })
    .eq("id", input.id)
    .select("id")
    .maybeSingle();
  if (error) failed("assign item");
  if (!data) throw new Error("This item is unavailable.");
}

export async function listUrgentNotices(ctx: PinContext): Promise<UrgentNotice[]> {
  await roleFor(ctx, "overview", true);
  const { data, error } = await db()
    .from("workspace_urgent")
    .select("id,title,due_on")
    .eq("status", "active")
    .order("due_on")
    .order("created_at", { ascending: false });
  if (error) failed("read urgent work");
  return data as UrgentNotice[];
}

export async function publishUrgentNotice(
  ctx: PinContext,
  input: { title: string; due_on?: string | undefined },
) {
  await roleFor(ctx, "team");
  const { error } = await db()
    .from("workspace_urgent")
    .insert({ title: input.title, due_on: input.due_on ?? null });
  if (error) failed("publish urgent work");
}

export async function resolveUrgentNotice(ctx: PinContext, id: string) {
  await roleFor(ctx, "team");
  const { error } = await db().from("workspace_urgent").update({ status: "resolved" }).eq("id", id);
  if (error) failed("resolve urgent work");
}

export async function listTeamWork(ctx: PinContext, weeksAgo: number): Promise<TeamWork[]> {
  await roleFor(ctx, "team-work", true);
  const { data, error } = await db().rpc("workspace_weekly_team_work", { p_weeks_ago: weeksAgo });
  if (error) failed("load team work");
  return data as TeamWork[];
}

const indiaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

async function readOfficeNetwork(): Promise<string | null> {
  const { data, error } = await db()
    .from("workspace_office_network")
    .select("public_ip")
    .eq("singleton", true)
    .maybeSingle();
  if (error) failed("load office network");
  return data ? (String(data.public_ip).split("/")[0] ?? null) : null;
}

type OfficePurpose = "status" | "enroll" | "in" | "out";

export async function newOfficeChallenge(ctx: PinContext, purpose: OfficePurpose) {
  const role = await roleFor(ctx, purpose === "status" || purpose === "enroll" ? "team-work" : "attendance", true);
  if (purpose === "enroll" && role !== "founder") throw new Error("Founder required.");
  if ((purpose === "in" || purpose === "out") && role !== "member") throw new Error("Member required.");
  return issueOfficeChallenge(ctx, purpose);
}

export async function officeNetworkSetup(ctx: PinContext, enroll: boolean, proof: string | null = null) {
  await roleFor(ctx, "team-work", !enroll);
  let candidate: string | undefined;
  let valid = false;
  if (proof) {
    try {
      candidate = await verifyOfficeProof(ctx, enroll ? "enroll" : "status", proof);
      valid = true;
    } catch { /* Fail closed; do not reveal IP or proof. */ }
  }
  if (enroll) {
    if (!candidate) throw new Error("Office network could not be verified. Recheck on the published app.");
    const { error } = await db()
      .from("workspace_office_network")
      .upsert({ singleton: true, public_ip: candidate }, { onConflict: "singleton" });
    if (error) failed("register office network");
  }
  const registered = await readOfficeNetwork();
  const network = !registered ? "not_configured"
    : candidate && officeNetworkFingerprint(registered) === candidate ? "verified" : "off_network";
  return {
    network,
    canEnroll: valid,
    diagnostic: { code: valid ? "NET-OK" : proof ? "NET-PROOF-INVALID" : "NET-PROOF-REQUIRED" } as const,
  };
}

export async function officeClock(ctx: PinContext, action: "in" | "out", proof: string | null = null) {
  const role = await roleFor(ctx, "attendance", true);
  if (role !== "member") throw new Error("Attendance check-in is for team members.");
  let candidate: string | undefined;
  if (proof) {
    try { candidate = await verifyOfficeProof(ctx, action, proof); }
    catch { /* Fail closed for attendance write. */ }
  }
  const registered = await readOfficeNetwork();
  const network = !registered ? "not_configured"
    : candidate && officeNetworkFingerprint(registered) === candidate ? "verified" : "off_network";
  const table = db().from("workspace_attendance");
  const result = network === "verified"
    ? await db().rpc("workspace_office_clock", { p_member: ctx.userId, p_action: action }).maybeSingle()
    : await table.select("status,clock_in_at,clock_out_at")
        .eq("member_id", ctx.userId).eq("work_date", indiaDay.format(new Date())).maybeSingle();
  if (result.error) failed("load office attendance");
  const today = result.data as { status: string; clock_in_at: string | null; clock_out_at: string | null } | null;
  return { network, today: today && {
    status: today.status, clock_in_at: today.clock_in_at, clock_out_at: today.clock_out_at,
  } };
}

export async function correctAttendanceTimes(ctx: PinContext, input: AttendanceTimeEdit) {
  await roleFor(ctx, "team");
  const attendance = db().from("workspace_attendance");
  const { data, error } = await attendance
    .select("work_date,clock_in_at,clock_out_at")
    .eq("id", input.id)
    .maybeSingle();
  if (error) failed("load attendance for edit");
  if (!data) throw new Error("This attendance record no longer exists.");
  const times = resolveAttendanceTimes(data, input);
  if (times.clock_in_at === data.clock_in_at && times.clock_out_at === data.clock_out_at) return;
  let update = attendance
    .update({
      ...times,
      recorded_by: ctx.userId,
      recorded_at: new Date().toISOString(),
    })
    .eq("id", input.id);
  for (const key of ["clock_in_at", "clock_out_at"] as const) {
    // A member can clock out while this edit is pending. Never overwrite that event silently.
    update = data[key] === null ? update.is(key, null) : update.eq(key, data[key]);
  }
  const saved = await update.select("id").maybeSingle();
  if (saved.error) failed("correct attendance times");
  if (!saved.data) throw new Error("Attendance changed while saving. Refresh and try again.");
}

export async function clientDetails(ctx: PinContext, id: string) {
  const role = await roleFor(ctx, "clients", true);
  const database = db();
  let client = database
    .from("clients")
    .select("id,business_name,category,location,status,joined_on")
    .eq("id", id);
  if (role === "member") client = client.neq("status", "archived");
  const { data, error } = await client.maybeSingle();
  if (error) failed("load client");
  if (!data) throw new Error("This client is unavailable.");
  const graphics = () =>
    database
      .from("workspace_content")
      .select("id", { count: "exact", head: true })
      .eq("client_id", id)
      .eq("is_graphic", true);
  const shoots = () =>
    database
      .from("workspace_schedule")
      .select("id", { count: "exact", head: true })
      .eq("client_id", id)
      .eq("kind", "shoots");
  const [total, complete, shootTotal, shootCompleted, notes] = await Promise.all([
    graphics(),
    graphics().in("status", ["approved", "published"]),
    shoots().neq("status", "cancelled"),
    shoots().eq("status", "completed"),
    database.from("workspace_client_notes").select("notes,info").eq("client_id", id).maybeSingle(),
  ]);
  if ([total, complete, shootTotal, shootCompleted, notes].some((entry) => entry.error))
    failed("load client progress");
  return {
    client: {
      category: data.category,
      location: data.location,
      status: data.status,
      workspace_notes: notes.data?.notes as string | undefined,
      workspace_information: (notes.data?.info as string | undefined) ?? "",
    },
    graphicsTotal: total.count ?? 0,
    graphicsCompleted: complete.count ?? 0,
    shootsTotal: shootTotal.count ?? 0,
    shootsCompleted: shootCompleted.count ?? 0,
  };
}

/** Shared client information; members may edit only non-archived clients. */
export async function saveClientInformation(ctx: PinContext, id: string, information: string) {
  const role = await roleFor(ctx, "clients");
  const database = db();
  let query = database.from("clients").select("id").eq("id", id);
  if (role === "member") query = query.neq("status", "archived");
  const { data: client, error: lookupError } = await query.maybeSingle();
  if (lookupError) failed("check client information access");
  if (!client) throw new Error("This client is unavailable.");
  const { error } = await database.from("workspace_client_notes").upsert(
    { client_id: id, info: information },
    { onConflict: "client_id" },
  );
  if (error) failed("save client information");
}

export async function saveClientNotes(ctx: PinContext, id: string, notes: string) {
  await roleFor(ctx, "team");
  const { error } = await db()
    .from("workspace_client_notes")
    .upsert({ client_id: id, notes }, { onConflict: "client_id" });
  if (error) failed("save client notes");
}

export async function tagGraphic(ctx: PinContext, id: string, isGraphic: boolean) {
  const role = await roleFor(ctx, "calendar");
  let query = db().from("workspace_content").update({ is_graphic: isGraphic }).eq("id", id);
  if (role === "member")
    query = query.eq("assignee_id", ctx.userId).in("status", ["planned", "in_review"]);
  const { data, error } = await query.select("id").maybeSingle();
  if (error) failed("save graphic type");
  if (!data) throw new Error("This item is unavailable or no longer editable.");
}

export async function createPrivateSubmission(ctx: PinContext, input: SubmissionInput) {
  const role = await roleFor(ctx, "overview");
  if (role !== "member") throw new Error("Only a team member can submit to the Founder.");
  // Use the authenticated account; do not accept ownership, status or timestamps from the form.
  const { error } = await db().from("workspace_founder_submissions").insert({
    member_id: ctx.userId,
    category: input.category,
    title: input.title,
    details: input.details,
  });
  if (error) failed("save private submission");
}

export async function listPrivateSubmissions(ctx: PinContext, input: InboxInput) {
  await roleFor(ctx, "team-work", true);
  const start = input.page * submissionPageSize;
  let query = db()
    .from("workspace_founder_submissions")
    .select("id,member_id,category,title,details,created_at,reviewed_at");
  if (input.filter === "pending") query = query.is("reviewed_at", null);
  if (input.filter === "reviewed") query = query.not("reviewed_at", "is", null);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + submissionPageSize);
  if (error) failed("read private inbox");
  const visible = (data as Array<Omit<Submission, "memberName">>).slice(0, submissionPageSize);
  const ids = [...new Set(visible.flatMap((row) => (row.member_id ? [row.member_id] : [])))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profiles, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("id,full_name,email")
      .in("id", ids);
    if (profileError) failed("read submission authors");
    for (const profile of profiles)
      names.set(profile.id, profile.full_name?.trim() || profile.email || "Team member");
  }
  return {
    hasNext: data.length > submissionPageSize,
    entries: visible.map((row): Submission => ({
      ...row,
      memberName: row.member_id
        ? (names.get(row.member_id) ?? "Team member")
        : "Former team member",
    })),
  };
}

export async function reviewPrivateSubmission(ctx: PinContext, id: string) {
  await roleFor(ctx, "team");
  const { error } = await db()
    .from("workspace_founder_submissions")
    .update({ reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .is("reviewed_at", null);
  if (error) failed("review private submission");
}

export async function updateItem(ctx: PinContext, input: UpdateItem) {
  const role = await roleFor(ctx, input.module);
  if (!canUpdateStatus(role, input)) throw new Error("Only a Founder can set this status.");
  const column = input.module === "pipeline" ? "stage" : "status";
  let query = db()
    .from(tables[input.module])
    .update({ [column]: input.status })
    .eq("id", input.id);
  if (isSchedule(input.module)) query = query.eq("kind", input.module);
  if (role === "member") {
    query = query.eq("assignee_id", ctx.userId);
    if (isSchedule(input.module)) query = query.neq("status", "cancelled");
    if (input.module === "calendar") query = query.in("status", ["planned", "in_review"]);
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error) failed("update item");
  if (!data) throw new Error("This item is unavailable or no longer editable.");
}

export async function deleteWorkspaceRecord(ctx: PinContext, input: DeleteWorkspaceRecord) {
  await roleFor(ctx, "team");
  const { data, error } = await db()
    .from(input.module === "pipeline" ? "workspace_leads" : "workspace_attendance")
    .delete()
    .eq("id", input.id)
    .select("id")
    .maybeSingle();
  if (error) failed("delete workspace record");
  if (!data) throw new Error("This record was not found. Refresh the page and try again.");
}
