import { createServerFn } from "@tanstack/react-start";
import { requireFounderPin } from "./founder-pin.middleware";

// Only the authenticated Founder with a verified session PIN can invoke this.
// Never call the intern Supabase project from a browser.
export const getFounderInternOverview = createServerFn({ method: "GET" })
  .middleware([requireFounderPin])
  .handler(async () => {
    const { readInternOverview } = await import("./intern-overview.server");
    try {
      return { ok: true as const, data: await readInternOverview() };
    } catch (error) {
      // Only non-sensitive error categories are returned. This function still
      // requires the existing authenticated Founder + verified PIN middleware.
      const code = error instanceof Error && error.message.startsWith("INTERN_DIAG:")
        ? error.message.slice("INTERN_DIAG:".length)
        : "SERVER_ERROR";
      console.error("[InternOverview] Failed. Diagnostic code:", code);
      return { ok: false as const, code };
    }
  });
