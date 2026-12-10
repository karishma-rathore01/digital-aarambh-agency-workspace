import { createFileRoute, notFound, redirect, Link } from "@tanstack/react-router";
import { TeamWorkDashboard } from "@/components/workspace/team-operations-dashboard";
import { WorkspaceModule } from "@/components/workspace/workspace-module";
import { ChartNoAxesColumn, ChevronRight } from "lucide-react";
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
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Link to="/">Workspace</Link>
                <ChevronRight className="size-3" />
                Team analytics
              </p>
              <div className="mt-4 flex items-center gap-3">
                <span className="module-hero-icon">
                  <ChartNoAxesColumn className="size-6" />
                </span>
                <div>
                  <p className="eyebrow text-primary">Agency reporting</p>
                  <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Team analytics</h1>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Explore assigned work and historical weekly delivery records.
              </p>
            </div>
          </header>
        )}
        <TeamWorkDashboard />
      </div>
    );
  return <WorkspaceModule key={module} module={module} />;
}
