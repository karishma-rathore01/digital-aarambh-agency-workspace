import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertFounderPinSession, type PinContext } from "./founder-pin.server";
import {
  canUpdateStatus,
  isShared,
  monthBounds,
  type Choice,
  type CreateItem,
  type Module,
  type UpdateItem,
  type WorkspaceView,
} from "./workspace-mvp";

const db = () => supabaseAdmin as unknown as SupabaseClient;
const tables = {
  clients: "clients",
  pipeline: "workspace_leads",
  tasks: "workspace_tasks",
  calendar: "workspace_content",
} as const;

function failed(operation: string): never {
  console.error(`[workspace] ${operation} failed`);
  throw new Error("Could not complete this request. Check the workspace setup or try again.");
}

async function roleFor(ctx: PinContext, module: Module) {
  const { data, error } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (error) failed("read role");
  if (data?.role === "founder") {
    await assertFounderPinSession(ctx);
    return "founder" as const;
  }
  if (data?.role === "member" && isShared(module)) return "member" as const;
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

export async function listItems(
  ctx: PinContext,
  module: Module,
  month?: string,
): Promise<WorkspaceView> {
  const role = await roleFor(ctx, module);
  const view: WorkspaceView = { role, items: [], clients: [], people: [] };
  if (module === "clients") {
    const { data, error } = await supabaseAdmin
      .from("clients")
      .select("id,business_name,category,location,status,joined_on")
      .order("created_at", { ascending: false });
    if (error) failed("list clients");
    view.items = data.map((row) => ({
      id: row.id,
      title: row.business_name,
      detail: [row.category, row.location].filter(Boolean).join(" · "),
      status: row.status,
      date: row.joined_on,
    }));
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
    const { data, error } = await db()
      .from(tables.pipeline)
      .select("id,title,contact,stage,follow_up")
      .order("created_at", { ascending: false });
    if (error) failed("list pipeline");
    view.items = data.map((row) => ({
      id: row.id,
      title: row.title,
      detail: row.contact,
      status: row.stage,
      date: row.follow_up,
    }));
    return view;
  }
  const isTask = module === "tasks";
  const columns = isTask
    ? "id,title,client_id,assignee_id,due_on,status"
    : "id,title,client_id,assignee_id,scheduled_on,channel,status";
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
  }>;
  view.items = assigned.map((row) => ({
    id: row.id,
    title: row.title,
    detail: row.channel ?? null,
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
  }
  return view;
}

// Called only by createWorkspaceItem after requireFounderPin verifies the session.
export async function createItem(input: CreateItem) {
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
  if (input.module === "clients") {
    const { error } = await supabaseAdmin.from("clients").insert({
      business_name: input.business_name,
      category: input.category,
      contact_name: input.contact_name ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      location: input.location ?? null,
      instagram_url: input.instagram_url ?? null,
      website_url: input.website_url ?? null,
      joined_on: input.joined_on ?? null,
    });
    if (error) failed("create client");
    return;
  }
  if ((input.module === "tasks" || input.module === "calendar") && input.assignee_id) {
    const { data, error } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("user_id", input.assignee_id)
      .maybeSingle();
    if (error) failed("verify assignee");
    if (!data) throw new Error("Select a user with a workspace role.");
  }
  const fields = Object.fromEntries(
    Object.entries(input).filter(([key, value]) => key !== "module" && value !== undefined),
  );
  const { error } = await db().from(tables[input.module]).insert(fields);
  if (error) failed("create item");
}

export async function updateItem(ctx: PinContext, input: UpdateItem) {
  const role = await roleFor(ctx, input.module);
  if (!canUpdateStatus(role, input)) throw new Error("Only a Founder can set this status.");
  const column = input.module === "pipeline" ? "stage" : "status";
  let query = db()
    .from(tables[input.module])
    .update({ [column]: input.status })
    .eq("id", input.id);
  if (role === "member") {
    query = query.eq("assignee_id", ctx.userId);
    if (input.module === "calendar") query = query.in("status", ["planned", "in_review"]);
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error) failed("update item");
  if (!data) throw new Error("This item is unavailable or no longer editable.");
}
