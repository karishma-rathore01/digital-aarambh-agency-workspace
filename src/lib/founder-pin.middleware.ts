import { createMiddleware } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Use on every Founder-only server function: .middleware([requireFounderPin]).
// Rejects non-Founders and Founders whose PIN isn't verified for this login session.
export const requireFounderPin = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { assertFounderPinSession } = await import("./founder-pin.server");
    await assertFounderPinSession(context);
    return next();
  });
