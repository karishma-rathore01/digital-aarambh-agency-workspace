import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assignmentSchema,
  createSchema,
  listSchema,
  updateSchema,
  urgentCreateSchema,
  urgentResolveSchema,
} from "./workspace-mvp";

export const listWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => listSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { listItems } = await import("./workspace-mvp.server");
    return listItems(context, data.module, data.month);
  });

export const createWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => createSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { createItem } = await import("./workspace-mvp.server");
    await createItem(context, data);
  });

export const updateWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => updateSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { updateItem } = await import("./workspace-mvp.server");
    await updateItem(context, data);
  });

export const assignWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => assignmentSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { assignItem } = await import("./workspace-mvp.server");
    await assignItem(context, data);
  });

export const listWorkspaceUrgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listUrgentNotices } = await import("./workspace-mvp.server");
    return listUrgentNotices(context);
  });

export const publishWorkspaceUrgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => urgentCreateSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { publishUrgentNotice } = await import("./workspace-mvp.server");
    await publishUrgentNotice(context, data);
  });

export const resolveWorkspaceUrgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => urgentResolveSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { resolveUrgentNotice } = await import("./workspace-mvp.server");
    await resolveUrgentNotice(context, data.id);
  });

export const listWorkspaceTeamWork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listTeamWork } = await import("./workspace-mvp.server");
    return listTeamWork(context);
  });
