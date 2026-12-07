import { createServerFn } from "@tanstack/react-start";
import { requireFounderPin } from "./founder-pin.middleware";

// Only the authenticated Founder with a verified session PIN can invoke this.
// Never call the intern Supabase project from a browser.
export const getFounderInternOverview = createServerFn({ method: "GET" })
  .middleware([requireFounderPin])
  .handler(async () => {
    const { readInternOverview } = await import("./intern-overview.server");
    return readInternOverview();
  });
