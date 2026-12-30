import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { WorkspaceModule } from "@/components/workspace/workspace-module";
import { moduleSchema } from "@/lib/workspace-mvp";

export const Route = createFileRoute("/_authenticated/ops/$module")({
  beforeLoad: ({ params }) => {
    if (params.module === "meetings") throw redirect({ to: "/", replace: true });
    // Team analytics was removed; old links open the team directory.
    if (params.module === "team-work")
      throw redirect({ to: "/ops/$module", params: { module: "team" }, replace: true });
    const module = moduleSchema.safeParse(params.module);
    if (!module.success) throw notFound();
    return { module: module.data };
  },
  component: Page,
});

function Page() {
  const { module } = Route.useRouteContext();
  return <WorkspaceModule key={module} module={module} />;
}
