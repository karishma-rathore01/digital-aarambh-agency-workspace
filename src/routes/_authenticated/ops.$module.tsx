import { createFileRoute, notFound } from "@tanstack/react-router";
import { TeamWorkDashboard } from "@/components/workspace/team-operations-dashboard";
import { WorkspaceModule } from "@/components/workspace/workspace-module";
import { moduleSchema } from "@/lib/workspace-mvp";

export const Route = createFileRoute("/_authenticated/ops/$module")({
  beforeLoad: ({ params }) => {
    const module = moduleSchema.safeParse(params.module);
    if (!module.success) throw notFound();
    return { module: module.data };
  },
  component: Page,
});

function Page() {
  const { module } = Route.useRouteContext();
  if (module === "team-work")
    return (
      <div className="mx-auto w-full max-w-7xl p-4 md:p-8">
        <TeamWorkDashboard />
      </div>
    );
  return <WorkspaceModule key={module} module={module} />;
}
