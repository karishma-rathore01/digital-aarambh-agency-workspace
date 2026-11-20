import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { FounderInbox, SubmitToFounder } from "@/components/workspace/founder-submissions";
import { FounderAttendance, OfficeAttendance } from "@/components/workspace/office-attendance";
import { ArrowUpRight } from "lucide-react";
import { TeamWorkDashboard, UrgentWork } from "@/components/workspace/team-operations-dashboard";
import { moduleMeta } from "@/components/workspace/module-meta";
import { useWorkspaceRole } from "@/components/workspace/workspace-role";
import { isShared, modules } from "@/lib/workspace-mvp";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({ meta: [{ title: "Overview · Digitial Aarambh" }] }),
  component: Index,
});

function Index() {
  const role = useWorkspaceRole();
  const founder = role === "founder";
  const { user } = getRouteApi("/_authenticated").useRouteContext();
  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 md:px-8 md:py-12">
      <section className="rounded-3xl border bg-gradient-warm p-8 shadow-card md:p-12">
        <p className="eyebrow text-primary">Digitial Aarambh · Agency Workspace</p>
        <h1 className="mt-3 text-4xl font-semibold md:text-5xl">
          {founder ? "Founder Dashboard" : "Team Dashboard"}
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          {founder
            ? "Manage clients, follow up with leads and plan the team's next work."
            : "See your assigned work, deadlines and upcoming content in one place."}
        </p>
      </section>
      <UrgentWork />
      {founder ? (
        <FounderAttendance founderId={user.id} />
      ) : (
        role === "member" && <OfficeAttendance memberId={user.id} />
      )}
      {founder ? <FounderInbox /> : <SubmitToFounder />}
      {founder && <TeamWorkDashboard />}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Workspace modules">
        {modules
          .filter((module) => founder || isShared(module))
          .map((module) => {
            const meta = moduleMeta[module];
            return (
              <Link
                to="/ops/$module"
                params={{ module }}
                key={module}
                className="rounded-2xl border bg-card p-6 shadow-card transition hover:border-primary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex justify-between text-primary">
                  <meta.icon className="size-5" />
                  <ArrowUpRight className="size-4" />
                </div>
                <h2 className="mt-5 text-xl font-semibold">{meta.label}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{meta.description}</p>
              </Link>
            );
          })}
      </section>
    </div>
  );
}
