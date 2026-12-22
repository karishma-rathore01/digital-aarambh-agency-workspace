import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { TeamWorkDashboard } from "@/components/workspace/team-operations-dashboard";
import { WorkspaceModule } from "@/components/workspace/workspace-module";
import { useWorkspaceRole } from "@/components/workspace/workspace-role";
import { moduleSchema } from "@/lib/workspace-mvp";

export const Route = createFileRoute("/_authenticated/ops/$module")({
  beforeLoad: ({ params }) => {
    if (params.module === "meetings") throw redirect({ to: "/", replace: true });
    const module = moduleSchema.safeParse(params.module);
    if (!module.success) throw notFound();
    return { module: module.data };
  },
  component: Page,
});

function Page() {
  const { module } = Route.useRouteContext();
  const role = useWorkspaceRole();
  if (module === "team-work")
    return (
      <div className="module-page mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 xl:px-8 xl:py-7">
        {role === "founder" && (
          <header className="module-hero">
            <div>
              <h1 className="text-3xl font-semibold sm:text-4xl">Team analytics</h1>
              <p className="mt-3 text-sm text-muted-foreground">
                Explore assigned work and weekly delivery records.
              </p>
            </div>
          </header>
        )}
        <TeamWorkDashboard />
      </div>
    );
  return <WorkspaceModule key={module} module={module} />;
}
