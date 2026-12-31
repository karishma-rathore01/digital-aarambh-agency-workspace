import { issueOfficeChallenge, verifyOfficeProof } from "./office-proof.server";
import { monthDays, monthTotals } from "./attendance-report";
import {
  matchOfficeNetwork,
  readOfficeAddresses,
  registerOfficeAddress,
} from "./office-registry.server";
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
  effectiveAttendanceStatus,
  indiaAttendanceDate,
  type AttendanceTimeEdit,
  type DeleteWorkspaceRecord,
  type Assignment,
  type Choice,
  type CreateItem,
  type Module,
  type UpdateItem,
  type UrgentNotice,
  type WorkspaceView,
  type SalesActivityInput,
  type SalesActivityRecord,
  type DailySalesReportInput,
  type DailySalesReport,
  type OfficeNetworkView,
  type DailyPlanInput,
  type MemberDetailsInput,
  type AttendanceDayInput,
  statusHasTimes,
  type ClientCountKind,
  type ClientCountsInput, type MemberClassificationInput, type LeaveRequestInput, type LeaveReviewInput,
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

async function options(peopleOnly = false) {
  // Most modules need assignee choices, not the entire client directory.
  const [roles, profiles, clients] = await Promise.all([
    supabaseAdmin.from("user_roles").select("user_id"),
    supabaseAdmin.from("profiles").select("id,full_name,email").order("full_name"),
    peopleOnly
      ? Promise.resolve(null)
      : supabaseAdmin.from("clients").select("id,business_name")
          .neq("status", "archived").order("business_name"),
  ]);
  if (roles.error || profiles.error || clients?.error) failed("load options");
  const ids = new Set(roles.data.map((row) => row.user_id));
  return {
    clients: (clients?.data ?? []).map((row) => ({ id: row.id, name: row.business_name })),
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

async function memberAssignments(table: "workspace_client_assignees" | "workspace_task_assignees", userId: string) {
  const column = table === "workspace_client_assignees" ? "client_id" : "task_id";
  const { data, error } = await db().from(table).select(column).eq("member_id", userId);
  if (error) failed("read assigned records");
  return (data as unknown as Record<string, unknown>[]).map((row) => String(row[column]));
}

async function assignedClients(id: string): Promise<Choice[]> {
  const clientIds = await memberAssignments("workspace_client_assignees", id);
  if (!clientIds.length) return [];
  const { data, error } = await db().from("clients")
    .select("id,business_name").in("id", clientIds)
    .neq("status", "archived").order("business_name");
  if (error) failed("load assigned clients");
  return data.map((row) => ({ id: row.id, name: row.business_name }));
}

/** Every client that is not archived. Tasks offer this list to the Founder and all members. */
async function openClients(): Promise<Choice[]> {
  const { data, error } = await db().from("clients")
    .select("id,business_name").neq("status", "archived").order("business_name");
  if (error) failed("load clients");
  return data.map((row) => ({ id: row.id, name: row.business_name }));
}

async function validateOpenClients(clientIds: string[]) {
  if (!clientIds.length) return;
  const { data, error } = await db().from("clients")
    .select("id").in("id", clientIds).neq("status", "archived");
  if (error) failed("verify task clients");
  if (data.length !== clientIds.length) throw new Error("A selected client is no longer available.");
}

async function activeClients(): Promise<Choice[]> {
  const {data,error} = await db().from("clients").select("id,business_name").eq("status","active").order("business_name");
  if (error) failed("load active clients");
  return data.map((row) => ({id:row.id,name:row.business_name}));
}

async function validateActiveClient(clientId: string) {
  const {data,error} = await db().from("clients").select("id").eq("id",clientId).eq("status","active").maybeSingle();
  if (error) failed("verify active client");
  if (!data) throw new Error("Select an active client.");
}

async function validateAssignedClient(userId: string, clientId: string) {
  const ids = await memberAssignments("workspace_client_assignees", userId);
  if (!ids.includes(clientId))
    throw new Error("Choose one of your assigned active clients.");
  const { data, error } = await db().from("clients").select("status")
    .eq("id", clientId).maybeSingle();
  if (error) failed("verify assigned client");
  if (!data || data.status === "archived")
    throw new Error("Choose one of your assigned active clients.");
}

async function writeAssignees(
  table: "workspace_client_assignees" | "workspace_task_assignees",
  column: "client_id" | "task_id",
  recordId: string,
  people: string[],
) {
  const ids = [...new Set(people)];
  for (const id of ids) await validateWorkspaceUser(id);
  const { error: deleteError } = await db().from(table).delete().eq(column, recordId);
  if (deleteError) failed("replace assignments");
  if (ids.length) {
    const { error } = await db().from(table).insert(
      ids.map((member_id) => ({ [column]: recordId, member_id })),
    );
    if (error) failed("save assignments");
  }
}

async function assignmentMap(
  table: "workspace_client_assignees" | "workspace_task_assignees",
  column: "client_id" | "task_id",
  ids: string[],
) {
  const map = new Map<string, string[]>();
  if (!ids.length) return map;
  const { data, error } = await db().from(table).select(`${column},member_id`).in(column, ids);
  if (error) failed("load record assignments");
  for (const row of data as unknown as Record<string, unknown>[]) {
    const id = String(row[column]);
    map.set(id, [...(map.get(id) ?? []), String(row["member_id"])]);
  }
  return map;
}

export async function listItems(
  ctx: PinContext,
  module: Module,
  month?: string,
  todayOnly = false,
  passive = false,
): Promise<WorkspaceView> {
  const role = await roleFor(ctx, todayOnly ? "team" : module, todayOnly || passive);
  const view: WorkspaceView = { role, items: [], clients: [], people: [] };
  if (module === "clients") {
    let query = db()
      .from("clients")
      .select("id,business_name,category,location,status,joined_on,assignee_id");
    if (role === "member") query = query.neq("status", "archived");
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) failed("list clients");
    const clientAssignments = await assignmentMap("workspace_client_assignees", "client_id", data.map((row) => row.id));
    view.items = data.map((row) => ({
      id: row.id,
      assignee_ids: clientAssignments.get(row.id) ?? [],
      title: row.business_name,
      detail: [row.category, row.location].filter(Boolean).join(" · "),
      status: row.status,
      date: row.joined_on,
      assignee_id: row.assignee_id,
    }));
    if (role === "founder") view.people = (await options(true)).people;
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
    if (role === "founder") view.people = (await options(true)).people;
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
    if (role === "founder") view.people = (await options(true)).people;
    return view;
  }
  const isTask = module === "tasks";
  const columns = isTask
    ? "*"
    : "id,title,client_id,assignee_id,scheduled_on,channel,channels,content_kind,status,is_graphic";
  let query = db().from(tables[module]).select(columns);
  if (role === "member") {
    if (isTask) {
      const taskIds = await memberAssignments("workspace_task_assignees", ctx.userId);
      if (!taskIds.length) {
        view.clients = await openClients();
        return view;
      }
      query = query.in("id", taskIds);
    } else query = query.eq("assignee_id", ctx.userId);
  }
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
    details?: string | null;
    created_at?: string | null;
    scheduled_on?: string;
    channel?: string;
    channels?: string[];
    content_kind?: string;
    is_graphic?: boolean;
  }>;
  const taskAssignments = isTask ? await assignmentMap("workspace_task_assignees", "task_id", assigned.map((row) => row.id)) : new Map<string, string[]>();
  view.items = assigned.map((row) => ({
    ...(isTask ? { assignee_ids: taskAssignments.get(row.id) ?? [] } : {}),
    id: row.id,
    title: row.title,
    detail: !isTask ? `${row.content_kind ?? "graphic"} · ${(row.channels ?? (row.channel ? [row.channel] : [])).join(", ")}` : row.details ?? null,
    channels: row.channels ?? (row.channel ? [row.channel] : []),
    content_kind: row.content_kind ?? "graphic",
    is_graphic: row.is_graphic ?? false,
    status: row.status,
    date: (isTask ? row.due_on : row.scheduled_on) ?? null,
    ...(isTask ? { posted_at: row.created_at ?? null } : {}),
    client_id: row.client_id,
    assignee_id: row.assignee_id,
  }));
  if (role === "founder") {
    Object.assign(view, await options());
    if (!isTask) view.clients = await activeClients();
  } else {
    if (isTask) view.people = (await options(true)).people;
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
    const owned = module === "calendar" ? await activeClients() : await openClients();
    view.clients = [
      ...new Map([...view.clients, ...owned].map((entry) => [entry.id, entry])).values(),
    ].sort((a, b) => a.name.localeCompare(b.name));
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
  if (input.module === "tasks") {
    const people = role === "member" ? [ctx.userId] : [...new Set(input.assignee_ids ?? [])];
    for (const person of people) await validateWorkspaceUser(person);
    const clientIds = [...new Set([...(input.client_ids ?? []), ...(input.client_id ? [input.client_id] : [])])];
    // Prevent accidentally creating hundreds of tasks in a single submission.
    if (input.titles.length * Math.max(clientIds.length, 1) > 100)
      throw new Error("Create a maximum of 100 tasks at a time (task lines × selected clients).");
    if (role === "member") {
      await validateOpenClients(clientIds);
    } else {
      // All selected client IDs must exist; never create tasks with invalid references.
      for (const clientId of clientIds) {
        const { data: existing, error } = await db().from("clients").select("id").eq("id", clientId).maybeSingle();
        if (error || !existing) throw new Error("A selected client is no longer available.");
      }
    }
    for (const title of input.titles) {
      for (const clientId of clientIds.length ? clientIds : [null]) {
        const { data: task, error } = await db().from("workspace_tasks").insert({
          title, client_id: clientId,
          assignee_id: people[0] ?? null, due_on: input.due_on ?? null,
          ...(input.details ? { details: input.details } : {}),
        }).select("id").single();
        if (error && input.details && (error.code === "PGRST204" || error.code === "42703"))
          throw new Error("Task details are not set up yet. Run ops/workspace-task-details.sql in Supabase.");
        if (error || !task) failed("create task");
        if (people.length) await writeAssignees("workspace_task_assignees", "task_id", task.id, people);
      }
    }
    return;
  }
  const assignee_id = role === "member" ? ctx.userId : (input.assignee_id ?? null);
  if (role === "founder" && assignee_id) await validateWorkspaceUser(assignee_id);
  if ("client_id" in input && input.client_id) {
    if (input.module === "calendar") await validateActiveClient(input.client_id);
    else if (role === "member") await validateAssignedClient(ctx.userId, input.client_id);
  }
  if (input.module === "clients") {
    const people = role === "member" ? [ctx.userId] : [...new Set(input.assignee_ids ?? (assignee_id ? [assignee_id] : []))];
    for (const person of people) await validateWorkspaceUser(person);
    const fields = Object.fromEntries(Object.entries(input).filter(
      ([key, value]) => !["module", "client_information", "assignee_id", "assignee_ids"].includes(key) && value !== undefined,
    ));
    const { data: created, error } = await db().from("clients")
      .insert({ ...fields, assignee_id: people[0] ?? null }).select("id").single();
    if (error || !created) failed("create client");
    if (people.length) await writeAssignees("workspace_client_assignees", "client_id", created.id, people);
    if (input.client_information) {
      const { error: notesError } = await db().from("workspace_client_notes")
        .upsert({ client_id: created.id, info: input.client_information }, { onConflict: "client_id" });
      if (notesError) failed("save new client information");
    }
    return;
  }
  if (input.module === "pipeline" && input.titles?.length) {
    const assignee = role === "member" ? ctx.userId : (input.assignee_id ?? null);
    if (assignee) await validateWorkspaceUser(assignee);
    for (const itemTitle of input.titles) {
      const {error} = await db().from("workspace_leads").insert({title:itemTitle,contact:input.contact ?? null,follow_up:input.follow_up ?? null,assignee_id:assignee});
      if (error) failed("create priority clients");
    }
    return;
  }
  if (input.module === "calendar") {
    for (const rawTitle of input.titles?.length ? input.titles : [input.title]) {
      const match = /^(graphic|reel|story)\s*[:|]\s*(.+)$/i.exec(rawTitle);
      const itemKind = (match?.[1]?.toLowerCase() ?? input.content_kind) as "graphic" | "reel" | "story";
      const itemTitle = match?.[2]?.trim() || rawTitle;
      const {error} = await db().from("workspace_content").insert({
        title:itemTitle,client_id:input.client_id,assignee_id,scheduled_on:input.scheduled_on,
        channel:input.channels[0],channels:[...new Set(input.channels)],content_kind:itemKind,
        is_graphic:itemKind === "graphic",
      });
      if (error) failed("create content");
    }
    return;
  }
  const fields = Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]) =>
        key !== "module" && key !== "assignee_id" && key !== "client_information" && key !== "titles" && value !== undefined,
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
  const people = input.module === "clients"
    ? [...new Set(input.assignee_ids ?? (input.assignee_id ? [input.assignee_id] : []))]
    : (input.assignee_id ? [input.assignee_id] : []);
  for (const person of people) await validateWorkspaceUser(person);
  const { data, error } = await db()
    .from(tables[input.module])
    .update({ assignee_id: people[0] ?? null })
    .eq("id", input.id)
    .select("id")
    .maybeSingle();
  if (error) failed("assign item");
  if (!data) throw new Error("This item is unavailable.");
  if (input.module === "clients")
    await writeAssignees("workspace_client_assignees", "client_id", input.id, people);
}

export async function assignClientsBulk(ctx: PinContext, memberId: string, clientIds: string[]) {
  await roleFor(ctx, "team");
  await validateWorkspaceUser(memberId);
  const ids = [...new Set(clientIds)];
  const { data: clients, error } = await db().from("clients")
    .select("id,assignee_id,status").in("id", ids);
  if (error) failed("load bulk client assignments");
  if (clients.length !== ids.length || clients.some((client) => client.status === "archived"))
    throw new Error("Select existing, non-archived clients.");
  const { error: insertError } = await db().from("workspace_client_assignees")
    .upsert(ids.map((client_id) => ({ client_id, member_id: memberId })),
      { onConflict: "client_id,member_id", ignoreDuplicates: true });
  if (insertError) failed("assign multiple clients");
  for (const client of clients) {
    if (!client.assignee_id) {
      const { error: updateError } = await db().from("clients")
        .update({ assignee_id: memberId })
        .eq("id", client.id).is("assignee_id", null);
      if (updateError) failed("update client primary assignee");
    }
  }
}

export async function listUrgentNotices(ctx: PinContext): Promise<UrgentNotice[]> {
  await roleFor(ctx, "overview", true);
  const { data, error } = await db()
    .from("workspace_urgent")
    .select("id,title,due_on,is_pinned")
    .eq("status", "active")
    .order("is_pinned", { ascending: false })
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

export async function pinUrgentNotice(ctx: PinContext, id: string, pinned: boolean) {
  await roleFor(ctx, "team");
  const { data, error } = await db().from("workspace_urgent")
    .update({ is_pinned: pinned }).eq("id", id).eq("status", "active")
    .select("id").maybeSingle();
  if (error) failed("pin urgent work");
  if (!data) throw new Error("This urgent work is no longer active.");
}

export async function resolveUrgentNotice(ctx: PinContext, id: string) {
  await roleFor(ctx, "team");
  const { error } = await db().from("workspace_urgent").update({ status: "resolved" }).eq("id", id);
  if (error) failed("resolve urgent work");
}

const indiaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

type OfficePurpose = "status" | "enroll" | "in" | "out";

export async function newOfficeChallenge(ctx: PinContext, purpose: OfficePurpose) {
  await roleFor(ctx, purpose === "status" || purpose === "enroll" ? "overview" : "attendance", true);
  return issueOfficeChallenge(ctx, purpose);
}

export async function officeNetworkSetup(
  ctx: PinContext,
  enroll: boolean,
  proof: string | null = null,
): Promise<OfficeNetworkView> {
  // Any member can connect the shared office network, but only with a fresh signed proof
  // of the connection they are on. The Founder can view it from anywhere.
  await roleFor(ctx, "overview", !enroll);
  let candidate: string | undefined;
  if (proof) {
    try {
      candidate = await verifyOfficeProof(ctx, enroll ? "enroll" : "status", proof);
    } catch { /* Fail closed; do not reveal IP or proof. */ }
  }
  if (enroll) {
    if (!candidate)
      throw new Error("Office network could not be verified. Turn off any VPN, then try again.");
    await registerOfficeAddress(candidate, ctx.userId, "wifi");
  }
  const { rows } = await readOfficeAddresses();
  return {
    network: matchOfficeNetwork(rows, candidate),
    canEnroll: Boolean(candidate),
    proof: candidate ? "accepted" : proof ? "rejected" : "missing",
  };
}

// One roster row per member, including people with no attendance record for the date.
// Does not alter the saved record, so Founder corrections automatically restore Present.
type DayTask = {
  id: string; title: string; status: string; client: string | null; details: string | null;
  due_on: string | null; added_at: string; completed_at: string | null;
};
/** Tasks added on one India calendar day, for each person they are assigned to. */
async function tasksAddedOn(date: string) {
  const start = new Date(`${date}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 24 * 60 * 60_000);
  // "*" because the optional details column may not exist yet.
  const { data, error } = await db().from("workspace_tasks").select("*")
    .gte("created_at", start.toISOString()).lt("created_at", end.toISOString()).order("created_at");
  if (error) failed("load the day's tasks");
  const byMember = new Map<string, DayTask[]>();
  if (!data.length) return byMember;
  const clientIds = [...new Set(data.flatMap((row) => row.client_id ? [row.client_id as string] : []))];
  const [people, clients] = await Promise.all([
    assignmentMap("workspace_task_assignees", "task_id", data.map((row) => row.id as string)),
    clientIds.length ? db().from("clients").select("id,business_name").in("id", clientIds) : null,
  ]);
  if (clients?.error) failed("load the day's clients");
  const names = new Map((clients?.data ?? []).map((row) => [row.id as string, row.business_name as string]));
  for (const row of data) {
    const task: DayTask = {
      id: row.id, title: row.title, status: row.status, client: names.get(row.client_id) ?? null,
      details: row.details || null, due_on: row.due_on ?? null,
      added_at: row.created_at, completed_at: row.completed_at ?? null,
    };
    for (const memberId of people.get(row.id) ?? [])
      byMember.set(memberId, [...(byMember.get(memberId) ?? []), task]);
  }
  return byMember;
}

export async function founderAttendanceSummary(ctx: PinContext, date: string) {
  await roleFor(ctx, "team", true);
  const now = new Date();
  const today = indiaAttendanceDate(now);
  if (date > today) throw new Error("Select today or an earlier date.");
  const [saved, work, first, roles, attendance, leaves] = await Promise.all([
    readMemberDates(),
    // Attendance must still open if the tasks cannot be read; failed() has already logged why.
    tasksAddedOn(date).catch(() => null),
    db().from("workspace_attendance").select("work_date").order("work_date").limit(1),
    db().from("user_roles").select("user_id").in("role", ["member"]),
    db().from("workspace_attendance")
      .select("id,member_id,work_date,status,clock_in_at,clock_out_at")
      .eq("work_date", date),
    db().from("workspace_leave_requests")
      .select("id,member_id,start_date,end_date,reason,status")
      .in("status", ["pending", "approved"]).lte("start_date", date).gte("end_date", date),
  ]);
  if (first.error || roles.error || attendance.error || leaves.error)
    failed("load founder attendance summary");
  const ids = roles.data.map((row) => row.user_id as string);
  const profiles = ids.length ? await db().from("profiles")
    .select("id,full_name,email,created_at").in("id", ids) : null;
  if (profiles?.error) failed("load attendance member names");
  const created = new Map((profiles?.data ?? []).map((row) => [row.id, row.created_at]));
  const began = (first.data?.[0]?.work_date as string | undefined) ?? today;
  const names = new Map((profiles?.data ?? []).map((profile) => [
    profile.id, profile.full_name?.trim() || profile.email || "Team member",
  ]));
  const byMember = new Map(attendance.data.map((row) => [row.member_id, row]));
  const leaveByMember = new Map(leaves.data.map((row) => [row.member_id, row]));
  // Do not infer absence for future dates, ongoing days, or unrecorded Sundays.
  const isSunday = new Date(`${date}T12:00:00+05:30`).getUTCDay() === 0;
  return { date, items: ids.map((memberId) => {
    const record = byMember.get(memberId);
    const item = record && {
      date: record.work_date, status: record.status,
      clock_in_at: record.clock_in_at, clock_out_at: record.clock_out_at,
    };
    const leave = leaveByMember.get(memberId);
    // A request shows as leave straight away; the Founder can still approve or reject it.
    // Attendance starts on the joining date. Without a saved one, the account date is a guess,
    // so it only prevents a false absence and never hides a real record.
    const joinedOn = saved.dates.get(memberId)?.joined_on ?? null;
    const account = created.get(memberId);
    const starts = joinedOn ?? (account ? indiaAttendanceDate(new Date(account)) : began);
    const notJoined = date < starts && (joinedOn !== null || (!item && !leave));
    const status = notJoined ? "not_joined"
      : item ? effectiveAttendanceStatus(item, today, now)
      : leave ? "leave"
      : date < today && date >= began && !isSunday ? "absent" : "unmarked";
    return {
      member_id: memberId, id: record?.id ?? null, name: names.get(memberId) ?? "Team member",
      status, joinedOn: starts,
      reason: item && status === "leave" && record?.status !== "leave" ? "Missing Clock Out" : null,
      recorded: (record?.status as string | undefined) ?? null,
      leave: leave ? {
        id: leave.id as string, start_date: leave.start_date as string,
        end_date: leave.end_date as string, reason: leave.reason as string,
        status: leave.status as "pending" | "approved",
      } : null,
      clock_in_at: record?.clock_in_at ?? null,
      clock_out_at: record?.clock_out_at ?? null,
      /** Null when the tasks could not be loaded. */
      work: work && (work.get(memberId) ?? []),
    };
  }).sort((a, b) => a.name.localeCompare(b.name)) };
}

const tableMissing = (code?: string) => code === "PGRST205" || code === "42P01";

export async function readAttendanceNote(ctx: PinContext) {
  await roleFor(ctx, "overview", true);
  const { data, error } = await db().from("workspace_attendance_note")
    .select("note").eq("singleton", true).maybeSingle();
  // Attendance must keep working before the note's SQL has been run.
  if (error && !tableMissing(error.code)) failed("load attendance note");
  return { note: (data?.note as string | undefined) ?? "" };
}

/** Founder + PIN only. An empty note removes it for everyone. */
export async function writeAttendanceNote(ctx: PinContext, note: string) {
  await roleFor(ctx, "team");
  const { error } = await db().from("workspace_attendance_note").upsert(
    { singleton: true, note, updated_by: ctx.userId, updated_at: new Date().toISOString() },
    { onConflict: "singleton" },
  );
  if (tableMissing(error?.code))
    throw new Error("Notes are not set up yet. Run ops/workspace-attendance-note.sql in Supabase.");
  if (error) failed("save attendance note");
}

type MemberDates = { joined_on: string | null; date_of_birth: string | null };
/** `ready` is false until ops/workspace-member-details.sql has been run. */
async function readMemberDates(id?: string) {
  let query = db().from("workspace_member_details").select("member_id,joined_on,date_of_birth");
  if (id) query = query.eq("member_id", id);
  const { data, error } = await query;
  if (tableMissing(error?.code))
    return { ready: false, dates: new Map<string, MemberDates>() };
  if (error) failed("load member dates");
  return {
    ready: true,
    dates: new Map(data.map((row) => [row.member_id as string, row as unknown as MemberDates])),
  };
}

/** Founder only: one person's details with attendance and task totals since they joined. */
export async function memberDetails(ctx: PinContext, id: string) {
  await roleFor(ctx, "team", true);
  const today = indiaAttendanceDate();
  const tasks = () => db().from("workspace_task_assignees")
    .select("task_id,workspace_tasks!inner(status)", { count: "exact", head: true })
    .eq("member_id", id);
  const [saved, access, profile, work, attendance, leaves, first, done, pending] = await Promise.all([
    readMemberDates(id),
    db().from("user_roles").select("role").eq("user_id", id).maybeSingle(),
    db().from("profiles").select("full_name,email,created_at").eq("id", id).maybeSingle(),
    db().from("workspace_member_classifications").select("seniority,department")
      .eq("member_id", id).maybeSingle(),
    db().from("workspace_attendance")
      .select("work_date,status,clock_in_at,clock_out_at", { count: "exact" })
      .eq("member_id", id).order("work_date"),
    db().from("workspace_leave_requests").select("start_date,end_date")
      .eq("member_id", id).eq("status", "pending"),
    db().from("workspace_attendance").select("work_date").order("work_date").limit(1),
    tasks().eq("workspace_tasks.status", "done"),
    tasks().neq("workspace_tasks.status", "done"),
  ]);
  if ([access, profile, work, attendance, leaves, first, done, pending].some((entry) => entry.error))
    failed("load member details");
  if (!access.data || !profile.data) throw new Error("This person no longer has workspace access.");
  const records = attendance.data ?? [];
  if ((attendance.count ?? 0) > records.length) failed("load the full attendance history");
  const created = indiaAttendanceDate(new Date(profile.data.created_at));
  const dates = saved.dates.get(id);
  const joined = dates?.joined_on ?? created;
  const began = (first.data?.[0]?.work_date as string | undefined) ?? today;
  const from = joined > began ? joined : began;
  const counted = dates?.joined_on ?? undefined;
  const days = records.map((row) => ({
    date: row.work_date as string, status: row.status as string,
    clock_in_at: row.clock_in_at as string | null, clock_out_at: row.clock_out_at as string | null,
  }));
  const history = [];
  const start = days[0] && days[0].date < from ? days[0].date : from;
  for (let month = start.slice(0, 7); month <= today.slice(0, 7); month = nextMonth(month))
    history.push(...monthDays({ month, today, from, joined: counted, days, leaves: leaves.data ?? [] }));
  const member = access.data.role === "member";
  return {
    id,
    name: (profile.data.full_name?.trim() || profile.data.email || "Team member") as string,
    email: profile.data.email as string | null,
    access: access.data.role as string,
    ready: saved.ready,
    joinedOn: joined,
    /** False when the joining date is only the day the account was created. */
    joinedSaved: Boolean(dates?.joined_on),
    dateOfBirth: dates?.date_of_birth ?? null,
    seniority: (work.data?.seniority as string | undefined) ?? null,
    department: (work.data?.department as string | undefined) ?? null,
    // The Founder has no attendance of their own.
    attendance: member ? monthTotals(history) : null,
    /** Kept in the database, but left out of the totals. */
    recordsBeforeJoining: counted ? days.filter((day) => day.date < counted).length : 0,
    tasks: { completed: done.count ?? 0, pending: pending.count ?? 0 },
  };
}
const nextMonth = (month: string) => {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
};

export async function saveMemberDetails(ctx: PinContext, input: MemberDetailsInput) {
  await roleFor(ctx, "team");
  const { data, error: lookupError } = await db().from("user_roles")
    .select("user_id").eq("user_id", input.member_id).maybeSingle();
  if (lookupError) failed("verify team member");
  if (!data) throw new Error("This person no longer has workspace access.");
  if (input.dates) {
    const { error } = await db().from("workspace_member_details").upsert(
      { member_id: input.member_id, ...input.dates, updated_at: new Date().toISOString() },
      { onConflict: "member_id" },
    );
    if (error) failed("save member dates");
  }
  if (input.work) await saveClassification(ctx, { member_id: input.member_id, ...input.work });
}

/** Monthly totals: every member for the Founder, only their own for a member. */
export async function attendanceReport(ctx: PinContext, month: string) {
  const role = await roleFor(ctx, "attendance", true);
  const today = indiaAttendanceDate();
  const [start, end] = monthBounds(month);
  let attendance = db().from("workspace_attendance")
    .select("member_id,work_date,status,clock_in_at,clock_out_at", { count: "exact" })
    .gte("work_date", start).lt("work_date", end);
  let leaves = db().from("workspace_leave_requests")
    .select("member_id,start_date,end_date")
    .eq("status", "pending").lt("start_date", end).gte("end_date", start);
  let roles = db().from("user_roles").select("user_id").eq("role", "member");
  if (role === "member") {
    attendance = attendance.eq("member_id", ctx.userId);
    leaves = leaves.eq("member_id", ctx.userId);
    roles = roles.eq("user_id", ctx.userId);
  }
  const [saved, people, days, waiting, first] = await Promise.all([
    readMemberDates(), roles, attendance, leaves,
    db().from("workspace_attendance").select("work_date").order("work_date").limit(1),
  ]);
  if (people.error || days.error || waiting.error || first.error) failed("load attendance report");
  // Never show totals built from a partly loaded month.
  if ((days.count ?? 0) > days.data.length) failed("load the full attendance month");
  const ids = people.data.map((row) => row.user_id as string);
  const profiles = ids.length
    ? await db().from("profiles").select("id,full_name,email,created_at").in("id", ids) : null;
  if (profiles?.error) failed("load attendance report names");
  const profile = new Map((profiles?.data ?? []).map((row) => [row.id, row]));
  // Attendance started on this date, so nobody can be absent before it or before they joined.
  const began = (first.data[0]?.work_date as string | undefined) ?? today;
  return {
    month,
    items: ids.map((memberId) => {
      const person = profile.get(memberId);
      const joined = saved.dates.get(memberId)?.joined_on
        ?? (person?.created_at ? indiaAttendanceDate(new Date(person.created_at)) : began);
      const calendar = monthDays({
          month, today,
          from: joined > began ? joined : began,
          joined: saved.dates.get(memberId)?.joined_on ?? undefined,
          days: days.data.filter((row) => row.member_id === memberId).map((row) => ({
            date: row.work_date as string, status: row.status as string,
            clock_in_at: row.clock_in_at as string | null,
            clock_out_at: row.clock_out_at as string | null,
          })),
          leaves: waiting.data.filter((row) => row.member_id === memberId),
      });
      return {
        member_id: memberId,
        name: (person?.full_name?.trim() || person?.email || "Team member") as string,
        ...monthTotals(calendar),
        days: calendar,
      };
    }).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Founder + PIN: set one member's attendance for one day, whether or not a record exists. */
export async function saveAttendanceDay(ctx: PinContext, input: AttendanceDayInput) {
  await roleFor(ctx, "team");
  if (input.date > indiaAttendanceDate()) throw new Error("Select today or an earlier date.");
  const { data: member, error: memberError } = await db().from("user_roles").select("user_id")
    .eq("user_id", input.member_id).eq("role", "member").maybeSingle();
  if (memberError) failed("verify team member");
  if (!member) throw new Error("Select an active team member.");
  const blank = { clock_in_at: null, clock_out_at: null };
  const seen = input.seen ?? blank;
  // An empty field means no time. An unchanged field keeps its exact original time.
  const times = statusHasTimes(input.status)
    ? resolveAttendanceTimes(
        {
          work_date: input.date,
          clock_in_at: input.clockIn ? seen.clock_in_at : null,
          clock_out_at: input.clockOut ? seen.clock_out_at : null,
        },
        { id: input.member_id, clockIn: input.clockIn, clockOut: input.clockOut },
      )
    : blank;
  const values = {
    ...times, status: input.status, recorded_by: ctx.userId, recorded_at: new Date().toISOString(),
  };
  const changed = "Attendance changed while you were editing. Close this and open it again.";
  if (!input.seen) {
    const { error } = await db().from("workspace_attendance")
      .insert({ ...values, member_id: input.member_id, work_date: input.date });
    if (error?.code === "23505") throw new Error(changed);
    if (error) failed("save attendance");
    return;
  }
  let update = db().from("workspace_attendance").update(values)
    .eq("member_id", input.member_id).eq("work_date", input.date);
  for (const key of ["clock_in_at", "clock_out_at"] as const)
    update = seen[key] === null ? update.is(key, null) : update.eq(key, seen[key]);
  const { data, error } = await update.select("id").maybeSingle();
  if (error) failed("save attendance");
  if (!data) throw new Error(changed);
}

export async function officeClock(
  ctx: PinContext,
  action: "in" | "out",
  proof: string | null = null
) {
  const role = await roleFor(ctx, "attendance", true);

  if (role !== "member") {
    throw new Error("Only active team members can clock attendance.");
  }

  let candidate: string | undefined;

  if (proof) {
    try {
      candidate = await verifyOfficeProof(ctx, action, proof);
    } catch {
      // Fail closed.
    }
  }

  const { rows } = await readOfficeAddresses();
  const network = matchOfficeNetwork(rows, candidate);

  const table = db().from("workspace_attendance");

  const result = network === "verified"
    ? await db().rpc("workspace_office_clock", {
        p_member: ctx.userId,
        p_action: action,
      }).maybeSingle()
    : await table
        .select("status,clock_in_at,clock_out_at")
        .eq("member_id", ctx.userId)
        .eq("work_date", indiaDay.format(new Date()))
        .maybeSingle();

  if (result.error) failed("load office attendance");

  const today = result.data as {
    status: string;
    clock_in_at: string | null;
    clock_out_at: string | null;
  } | null;

  return {
    network,
    proof: candidate ? ("accepted" as const) : proof ? ("rejected" as const) : ("missing" as const),
    today: today && {
      status: today.status,
      clock_in_at: today.clock_in_at,
      clock_out_at: today.clock_out_at,
   },
 };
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

/** Counts of real calendar and shoot records, before any manual correction. */
async function countClientWork(id: string) {
  const database = db();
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
  const results = await Promise.all([
    graphics(),
    graphics().in("status", ["approved", "published"]),
    shoots().neq("status", "cancelled"),
    shoots().eq("status", "completed"),
  ]);
  if (results.some((entry) => entry.error)) failed("load client progress");
  const [graphicsTotal, graphicsDone, shootsTotal, shootsDone] = results.map((r) => r.count ?? 0);
  return {
    graphics: { completed: graphicsDone!, total: graphicsTotal! },
    shoots: { completed: shootsDone!, total: shootsTotal! },
  };
}

const countColumns =
  "graphics_done_adjust,graphics_total_adjust,shoots_done_adjust,shoots_total_adjust";
// Undefined column: ops/workspace-client-counts.sql has not been applied yet.
const countsNotReady = (code?: string) => code === "42703" || code === "PGRST204";

async function clientWork(id: string) {
  const [recorded, saved] = await Promise.all([
    countClientWork(id),
    db().from("workspace_client_notes").select(countColumns).eq("client_id", id).maybeSingle(),
  ]);
  if (saved.error && !countsNotReady(saved.error.code)) failed("load client count corrections");
  const adjust = (saved.error ? null : saved.data) as Record<string, number> | null;
  const corrected = (kind: ClientCountKind) => {
    const done = adjust?.[`${kind}_done_adjust`] ?? 0;
    const all = adjust?.[`${kind}_total_adjust`] ?? 0;
    const total = Math.max(0, recorded[kind].total + all);
    return {
      completed: Math.min(total, Math.max(0, recorded[kind].completed + done)),
      total,
      edited: done !== 0 || all !== 0,
    };
  };
  return { graphics: corrected("graphics"), shoots: corrected("shoots") };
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
  const [work, notes] = await Promise.all([
    clientWork(id),
    database.from("workspace_client_notes").select("notes,info").eq("client_id", id).maybeSingle(),
  ]);
  if (notes.error) failed("load client notes");
  return {
    client: {
      category: data.category,
      location: data.location,
      status: data.status,
      workspace_notes: notes.data?.notes as string | undefined,
      workspace_information: (notes.data?.info as string | undefined) ?? "",
    },
    ...work,
  };
}

async function assertEditableClient(ctx: PinContext, id: string) {
  const role = await roleFor(ctx, "clients");
  let query = db().from("clients").select("id").eq("id", id);
  if (role === "member") query = query.neq("status", "archived");
  const { data, error } = await query.maybeSingle();
  if (error) failed("check client access");
  if (!data) throw new Error("This client is unavailable.");
}

/** Shared client information; members may edit only non-archived clients. */
export async function saveClientInformation(ctx: PinContext, id: string, information: string) {
  await assertEditableClient(ctx, id);
  const { error } = await db().from("workspace_client_notes").upsert(
    { client_id: id, info: information },
    { onConflict: "client_id" },
  );
  if (error) failed("save client information");
}

/** Founder and members can correct a client's graphics or shoots count. */
export async function saveClientCounts(ctx: PinContext, { id, kind, counts }: ClientCountsInput) {
  await assertEditableClient(ctx, id);
  const recorded = (await countClientWork(id))[kind];
  const { error } = await db()
    .from("workspace_client_notes")
    .upsert(
      {
        client_id: id,
        [`${kind}_done_adjust`]: counts ? counts.completed - recorded.completed : 0,
        [`${kind}_total_adjust`]: counts ? counts.total - recorded.total : 0,
      },
      { onConflict: "client_id" },
    );
  if (countsNotReady(error?.code))
    throw new Error("Count editing is not set up yet. Run ops/workspace-client-counts.sql in Supabase.");
  if (error) failed("save client counts");
  return (await clientWork(id))[kind];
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
  await roleFor(ctx, "team", true);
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

// Founder can update instructions without touching task title, dates, assignments or historical status.
export async function saveTaskDetails(ctx: PinContext, id: string, details: string) {
  await roleFor(ctx, "team");
  const { data, error } = await db().from("workspace_tasks").update({details}).eq("id", id).select("id").maybeSingle();
  if (error?.code === "PGRST204" || error?.code === "42703") throw new Error("Task details are not set up yet. Run ops/workspace-task-details.sql in Supabase.");
  if (error) failed("save task details");
  if (!data) throw new Error("This task no longer exists.");
}

export async function updateItem(ctx: PinContext, input: UpdateItem) {
  const role = await roleFor(ctx, input.module);
  if (!canUpdateStatus(role, input)) throw new Error("Only a Founder can set this status.");
  if (role === "member" && input.module === "tasks") {
    const ids = await memberAssignments("workspace_task_assignees", ctx.userId);
    if (!ids.includes(input.id)) throw new Error("This task is not assigned to you.");
  }
  const column = input.module === "pipeline" ? "stage" : "status";
  let query = db()
    .from(tables[input.module])
    .update({ [column]: input.status })
    .eq("id", input.id);
  if (isSchedule(input.module)) query = query.eq("kind", input.module);
  if (role === "member") {
    if (input.module !== "tasks") query = query.eq("assignee_id", ctx.userId);
    if (isSchedule(input.module)) query = query.neq("status", "cancelled");

  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error) failed("update item");
  if (!data) throw new Error("This item is unavailable or no longer editable.");
}

export async function deleteWorkspaceRecord(ctx: PinContext, input: DeleteWorkspaceRecord) {
  // Members can delete only their own tasks and content. Everything else needs a Founder with a PIN.
  const role = await roleFor(
    ctx,
    input.module === "tasks" || input.module === "calendar" ? input.module : "team",
  );
  if (role === "member" && input.module === "tasks") {
    const { data: owners, error } = await db().from("workspace_task_assignees")
      .select("member_id").eq("task_id", input.id);
    if (error) failed("check task assignment");
    if (!owners.some((row) => row.member_id === ctx.userId))
      throw new Error("This task is not assigned to you.");
    if (owners.length > 1)
      throw new Error("This task is shared with other people. Ask the Founder to delete it.");
  }
  if (input.module === "team") {
    // Removing workspace access is not the same as deleting an authentication account.
    if (input.id === ctx.userId) throw new Error("You cannot remove your own Founder access.");
    const { data: target, error: lookupError } = await db().from("user_roles")
      .select("role").eq("user_id", input.id).maybeSingle();
    if (lookupError) failed("check team member role");
    if (target?.role !== "member")
      throw new Error("Only team member workspace access can be removed here.");
    const { data, error } = await db().from("user_roles")
      .delete().eq("user_id", input.id).eq("role", "member")
      .select("user_id").maybeSingle();
    if (error) failed("remove team access");
    if (!data) throw new Error("Member access was already removed. Refresh and try again.");
    return;
  }
  if (input.module === "clients") {
    // Content has a RESTRICT foreign key; never silently erase a client's content history.
    const { count, error: dependencyError } = await db().from("workspace_content")
      .select("id", { head: true, count: "exact" }).eq("client_id", input.id);
    if (dependencyError) failed("check client content");
    if ((count ?? 0) > 0)
      throw new Error("This client has content calendar records. Delete those entries first, or archive the client instead.");
  }
  const table = input.module === "urgent" ? "workspace_urgent"
    : input.module === "attendance" ? "workspace_attendance"
    : tables[input.module];
  let query = db().from(table).delete().eq("id", input.id);
  if (input.module === "shoots") query = query.eq("kind", "shoots");
  if (role === "member" && input.module === "calendar") query = query.eq("assignee_id", ctx.userId);
  const { data, error } = await query.select("id").maybeSingle();
  if (error?.code === "23503")
    throw new Error("This record is linked to other data. Remove linked records first, or archive it instead.");
  if (error) failed("delete workspace record");
  if (!data) throw new Error("This record was not found. Refresh the page and try again.");
}

export async function listSalesActivity(ctx: PinContext, month: string): Promise<SalesActivityRecord[]> {
  const role = await roleFor(ctx, "pipeline");
  const [start,end] = monthBounds(month);
  let query = db().from("workspace_sales_activity")
    .select("id,member_id,customer_name,contact,activity_date,activity,remarks,next_follow_up,created_at")
    .gte("activity_date",start).lt("activity_date",end);
  if (role === "member") query = query.eq("member_id",ctx.userId);
  const {data,error} = await query.order("activity_date",{ascending:false}).order("created_at",{ascending:false});
  if (error) failed("list sales activity");
  const members = [...new Set(data.map((row) => row.member_id))];
  let names = new Map<string,string>();
  if (members.length) {
    const {data:people,error:peopleError} = await db().from("profiles").select("id,full_name,email").in("id",members);
    if (peopleError) failed("load sales authors");
    names = new Map(people.map((person) => [person.id,person.full_name?.trim() || person.email || "Team member"]));
  }
  return data.map((row) => ({...row,contact:row.contact ?? undefined,remarks:row.remarks ?? undefined,next_follow_up:row.next_follow_up ?? undefined,posted_by:names.get(row.member_id) ?? "Team member"}));
}

export async function addSalesActivity(ctx: PinContext, input: SalesActivityInput) {
  await roleFor(ctx,"pipeline");
  const {error} = await db().from("workspace_sales_activity").insert({
    ...input,member_id:ctx.userId,contact:input.contact ?? null,
    remarks:input.remarks ?? null,next_follow_up:input.next_follow_up ?? null,
  });
  if (error) failed("save sales activity");
}

// Do not rely on a hidden UI alone: prevent non-sales employees from accessing
// or writing daily sales reports through the server functions.
async function requireSalesDepartment(ctx: PinContext, role: string) {
  if (role === "founder") return;
  const {data,error} = await db().from("workspace_member_classifications")
    .select("department").eq("member_id",ctx.userId).maybeSingle();
  if (error) failed("verify sales department");
  if (data?.department !== "sales_marketing")
    throw new Error("Daily sales reports are available only to Sales & Marketing members.");
}

export async function listDailySalesReports(ctx: PinContext, month: string): Promise<DailySalesReport[]> {
  const role = await roleFor(ctx, "pipeline");
  await requireSalesDepartment(ctx,role);
  const [start,end] = monthBounds(month);
  let request = db().from("workspace_daily_sales_reports")
    .select("id,member_id,report_date,new_calls,interested,not_interested,no_response,details_shared,follow_ups,updated_at")
    .gte("report_date",start).lt("report_date",end);
  if (role === "member") request = request.eq("member_id",ctx.userId);
  const {data,error} = await request.order("report_date",{ascending:false});
  if (error) failed("list daily sales reports");
  const ids = [...new Set(data.map((row) => row.member_id))];
  const names = new Map<string,string>();
  if (ids.length) {
    const {data:people,error:peopleError} = await db().from("profiles")
      .select("id,full_name,email").in("id",ids);
    if (peopleError) failed("load daily report authors");
    for (const person of people) names.set(person.id,person.full_name?.trim() || person.email || "Team member");
  }
  return data.map((row) => ({...row,
    follow_ups: Array.isArray(row.follow_ups) ? row.follow_ups : [],
    posted_by:names.get(row.member_id) ?? "Team member",
  })) as DailySalesReport[];
}

export async function saveDailySalesReport(ctx: PinContext, input: DailySalesReportInput) {
  const role = await roleFor(ctx,"pipeline");
  await requireSalesDepartment(ctx,role);
  // Always bind the owner to the authenticated user; do not accept member_id from clients.
  const {error} = await db().from("workspace_daily_sales_reports").upsert({
    ...input, member_id:ctx.userId,updated_at:new Date().toISOString(),
  },{onConflict:"member_id,report_date"});
  if (error) failed("save daily sales report");
}

// Workspace operations: every endpoint performs its own role check. Client-supplied IDs
// are never used to choose whose daily plan/leave request gets created.
export async function myDailyWork(ctx: PinContext) {
  const role = await roleFor(ctx, "overview", true);
  if (role !== "member") throw new Error("Only team members can view personal work.");
  const date = indiaAttendanceDate();
  const [attendance, plan, assignments, classification] = await Promise.all([
    db().from("workspace_attendance").select("clock_in_at,clock_out_at")
      .eq("member_id", ctx.userId).eq("work_date", date).maybeSingle(),
    db().from("workspace_daily_plans").select("tasks,submitted_at")
      .eq("member_id", ctx.userId).eq("work_date", date).maybeSingle(),
    memberAssignments("workspace_task_assignees",ctx.userId),
    db().from("workspace_member_classifications").select("seniority,department")
      .eq("member_id",ctx.userId).maybeSingle(),
  ]);
  if (attendance.error || plan.error || classification.error) failed("load daily work");
  const pending = assignments.length ? await db().from("workspace_tasks")
    .select("id,title,status,due_on").in("id",assignments)
    .neq("status","done").order("due_on",{ascending:true,nullsFirst:false}).limit(50) : null;
  if (pending?.error) failed("load pending tasks");
  return {
    date, clocked_in: Boolean(attendance.data?.clock_in_at),
    clocked_out: Boolean(attendance.data?.clock_out_at),
    plan: (plan.data?.tasks as string[] | undefined) ?? null,
    pending: (pending?.data ?? []).map((item) => ({ id: item.id as string, title: item.title as string,
      status: item.status as string, due_on: item.due_on as string | null })),
    classification: classification.data,
  };
}

// Only the signed-in member can submit their plan. The linked task records keep
// their own completion states and stay in the Tasks module for historical review.
export async function saveDailyPlan(ctx: PinContext, input: DailyPlanInput) {
  const role = await roleFor(ctx,"overview");
  if (role !== "member") throw new Error("Only team members can submit a daily plan.");
  const date = indiaAttendanceDate();
  const { data: attendance, error: attendanceError } = await db().from("workspace_attendance")
    .select("clock_in_at").eq("member_id",ctx.userId).eq("work_date",date).maybeSingle();
  if (attendanceError) failed("verify daily clock-in");
  if (!attendance?.clock_in_at) throw new Error("Clock in before submitting today's work plan.");

  // A stable member/date/position key prevents duplicate Tasks after retries or edits.
  // Editing a line changes its title but never resets completed/in-progress status.
  for (const [position, title] of input.tasks.entries()) {
    const {data:existing,error:lookupError}=await db().from("workspace_tasks")
      .select("id,title").eq("daily_plan_member_id",ctx.userId)
      .eq("daily_plan_date",date).eq("daily_plan_position",position).maybeSingle();
    if (lookupError) failed("find daily task");
    if (existing) {
      if (existing.title !== title) {
        const {error:updateError}=await db().from("workspace_tasks")
          .update({title}).eq("id",existing.id);
        if (updateError) failed("update daily task");
      }
    } else {
      const {data:task,error:createError}=await db().from("workspace_tasks")
        .insert({title,assignee_id:ctx.userId,due_on:date,
          daily_plan_member_id:ctx.userId,daily_plan_date:date,daily_plan_position:position})
        .select("id").single();
      if (createError || !task) failed("create daily task");
      await writeAssignees("workspace_task_assignees","task_id",task.id,[ctx.userId]);
    }
  }
  // If the revised plan has fewer lines, retain old Tasks as history; do not
  // silently delete an already completed task or its audit trail.
  const {error}=await db().from("workspace_daily_plans").upsert({
    member_id:ctx.userId,work_date:date,tasks:input.tasks,submitted_at:new Date().toISOString(),
  },{onConflict:"member_id,work_date"});
  if (error) failed("save daily plan");
}

export async function myDailyPlanHistory(ctx: PinContext, month: string) {
  const role = await roleFor(ctx,"tasks",true);
  if (role !== "member") throw new Error("Only members can view their own work-plan history.");
  const [start,end]=monthBounds(month);
  const {data,error}=await db().from("workspace_daily_plans")
    .select("work_date,tasks,submitted_at")
    .eq("member_id",ctx.userId).gte("work_date",start).lt("work_date",end)
    .order("work_date",{ascending:false});
  if(error) failed("load daily plan history");
  return (data??[]).map(row=>({date:row.work_date as string,tasks:row.tasks as string[]}));
}

export async function listClassifications(ctx: PinContext) {
  const role = await roleFor(ctx,"overview",true);
  if (role !== "founder") throw new Error("Founder only.");
  const [roles, profiles, classifications] = await Promise.all([
    db().from("user_roles").select("user_id").eq("role","member"),
    db().from("profiles").select("id,full_name,email"),
    db().from("workspace_member_classifications").select("member_id,seniority,department"),
  ]);
  if (roles.error || profiles.error || classifications.error) failed("load team classifications");
  const byName = new Map(profiles.data.map((x)=>[x.id,x.full_name?.trim()||x.email||"Team member"]));
  const byClass = new Map(classifications.data.map((x)=>[x.member_id,x]));
  return roles.data.map((x)=>({ member_id:x.user_id,name:byName.get(x.user_id)??"Team member",
    seniority:byClass.get(x.user_id)?.seniority??"team_member",
    department:byClass.get(x.user_id)?.department??"sales_marketing",
    configured:byClass.has(x.user_id),
  })).sort((a,b)=>a.name.localeCompare(b.name));
}
export async function saveClassification(ctx: PinContext,input: MemberClassificationInput) {
  const role = await roleFor(ctx,"team");
  if (role !== "founder") throw new Error("Founder only.");
  const {data:member,error:memberError}=await db().from("user_roles").select("user_id")
    .eq("user_id",input.member_id).eq("role","member").maybeSingle();
  if (memberError) failed("verify team member");
  if (!member) throw new Error("Select an active team member.");
  const {error}=await db().from("workspace_member_classifications")
    .upsert(input,{onConflict:"member_id"});
  if(error) failed("save member classification");
}

export async function listLeaveRequests(ctx: PinContext) {
  const role = await roleFor(ctx,"overview",true);
  let query = db().from("workspace_leave_requests")
    .select("id,member_id,start_date,end_date,reason,status,created_at,reviewed_at")
    .order("created_at",{ascending:false}).limit(100);
  if (role === "member") query=query.eq("member_id",ctx.userId);
  const {data,error}=await query;
  if(error) failed("load leave requests");
  const ids=[...new Set(data.map((row)=>row.member_id))];
  const profiles=ids.length ? await db().from("profiles").select("id,full_name,email").in("id",ids) : null;
  if(profiles?.error) failed("load leave request names");
  const names=new Map((profiles?.data??[]).map((x)=>[x.id,x.full_name?.trim()||x.email||"Team member"]));
  return data.map((row)=>({...row,name:names.get(row.member_id)??"Team member"}));
}
export async function requestLeave(ctx: PinContext,input: LeaveRequestInput) {
  const role = await roleFor(ctx,"overview");
  if(role!=="member") throw new Error("Only team members can request leave.");
  // Prevent conflicting pending/approved requests for the same date range.
  const {data:existing,error:existingError}=await db().from("workspace_leave_requests")
    .select("id").eq("member_id",ctx.userId).in("status",["pending","approved"])
    .lte("start_date",input.end_date).gte("end_date",input.start_date).limit(1);
  if(existingError) failed("check leave overlap");
  if(existing.length) throw new Error("You already have a pending or approved leave covering these dates.");
  const {data:worked,error:workedError}=await db().from("workspace_attendance")
    .select("work_date").eq("member_id",ctx.userId).not("clock_in_at","is",null)
    .gte("work_date",input.start_date).lte("work_date",input.end_date).order("work_date").limit(1);
  if(workedError) failed("check attendance before leave");
  if(worked.length) throw new Error(`You clocked in on ${worked[0]!.work_date}, so it cannot be taken as leave.`);
  const {error}=await db().from("workspace_leave_requests")
    .insert({...input,member_id:ctx.userId});
  if(error) failed("submit leave request");
}
export async function reviewLeave(ctx: PinContext,input: LeaveReviewInput) {
  const role=await roleFor(ctx,"team");
  if(role!=="founder") throw new Error("Founder only.");
  const {error}=await db().rpc("workspace_review_leave",{
    p_id:input.id,p_decision:input.decision,p_reviewer:ctx.userId,
  });
  if(error) throw new Error("Could not review leave. The request may already be reviewed or overlap clocked attendance.");
}

/** A member can withdraw their own request until the Founder has decided. */
export async function cancelMyLeave(ctx: PinContext, id: string) {
  await roleFor(ctx, "overview");
  const { data, error } = await db().from("workspace_leave_requests")
    .select("id").eq("id", id).eq("member_id", ctx.userId).eq("status", "pending").maybeSingle();
  if (error) failed("load leave request");
  if (!data) throw new Error("This leave was already reviewed. Ask the Founder to change it.");
  const removed = await db().rpc("workspace_delete_leave", { p_id: id });
  if (removed.error) failed("cancel leave request");
}

export async function deleteLeave(ctx: PinContext, id: string) {
  const role = await roleFor(ctx, "team");
  if (role !== "founder") throw new Error("Founder only.");
  // Atomic RPC removes approval-created leave attendance only when untouched.
  // It refuses deletion if any attendance day has been manually modified.
  const { error } = await db().rpc("workspace_delete_leave", { p_id: id });
  if (error) throw new Error("Could not delete leave. Check if its attendance was already changed.");
}

export async function founderDailyPlans(ctx: PinContext, date: string) {
  const role = await roleFor(ctx,"team",true);
  if(role!=="founder") throw new Error("Founder only.");
  const {data,error}=await db().from("workspace_daily_plans")
    .select("member_id,work_date,tasks,submitted_at").eq("work_date",date)
    .order("submitted_at",{ascending:false});
  if(error) failed("load daily work plans");
  const ids=[...new Set(data.map(row=>row.member_id))];
  const profiles=ids.length ? await db().from("profiles").select("id,full_name,email").in("id",ids) : null;
  if(profiles?.error) failed("load daily plan authors");
  const names=new Map((profiles?.data??[]).map(x=>[x.id,x.full_name?.trim()||x.email||"Team member"]));
  return data.map(row=>({member_id:row.member_id,name:names.get(row.member_id)??"Team member",
    date:row.work_date,tasks:row.tasks as string[],submitted_at:row.submitted_at}));
}
