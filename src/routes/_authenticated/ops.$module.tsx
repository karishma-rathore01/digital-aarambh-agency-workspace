import { createFileRoute, notFound } from "@tanstack/react-router";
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
  return <WorkspaceModule key={module} module={module} />;
}
