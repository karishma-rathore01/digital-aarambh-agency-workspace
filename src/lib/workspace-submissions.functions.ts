import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { inboxSchema, reviewSchema, submissionSchema } from "./workspace-submissions";

export const submitToFounder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => submissionSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { createPrivateSubmission } = await import("./workspace-mvp.server");
    await createPrivateSubmission(context, data);
    return { received: true as const };
  });

export const listFounderInbox = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => inboxSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { listPrivateSubmissions } = await import("./workspace-mvp.server");
    return listPrivateSubmissions(context, data);
  });

export const reviewFounderSubmission = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => reviewSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { reviewPrivateSubmission } = await import("./workspace-mvp.server");
    await reviewPrivateSubmission(context, data.id);
  });
