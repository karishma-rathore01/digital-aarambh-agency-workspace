import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireFounderPin } from "./founder-pin.middleware";
import { createSchema, listSchema, updateSchema } from "./workspace-mvp";

export const listWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => listSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { listItems } = await import("./workspace-mvp.server");
    return listItems(context, data.module, data.month);
  });

export const createWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireFounderPin])
  .validator((value: unknown) => createSchema.parse(value))
  .handler(async ({ data }) => {
    const { createItem } = await import("./workspace-mvp.server");
    await createItem(data);
  });

export const updateWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => updateSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { updateItem } = await import("./workspace-mvp.server");
    await updateItem(context, data);
  });
