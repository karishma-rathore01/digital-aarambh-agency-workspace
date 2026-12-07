import { createFileRoute } from "@tanstack/react-router";
import { FounderInternOverview } from "@/components/workspace/founder-intern-overview";
import { useWorkspaceRole } from "@/components/workspace/workspace-role";

export const Route = createFileRoute("/_authenticated/intern-overview")({
  component: Page,
});

function Page() {
  const role = useWorkspaceRole();
  // Client-side privacy/UX guard; data is guarded again on the server by Founder PIN.
  if (role !== "founder") return <p className="p-6">Founder access required.</p>;
  return <FounderInternOverview />;
}
