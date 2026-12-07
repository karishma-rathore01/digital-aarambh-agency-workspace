import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { FounderInbox, SubmitToFounder } from "@/components/workspace/founder-submissions";
import { FounderAttendance, OfficeAttendance } from "@/components/workspace/office-attendance";
import { ArrowUpRight, BriefcaseBusiness, GraduationCap } from "lucide-react";
import { TeamWorkDashboard, UrgentWork } from "@/components/workspace/team-operations-dashboard";
import { moduleMeta } from "@/components/workspace/module-meta";
import { LeaveApplications, MyDailyPlanSummary, TeamClassifications, FounderDailyPlans, MyRoleAndDepartment, DepartmentSalesReport } from "@/components/workspace/daily-work-and-leave";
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
    <div className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:space-y-7 sm:px-5 md:py-8 xl:px-8">
      <section className="rounded-2xl border bg-gradient-warm p-5 shadow-card sm:rounded-3xl sm:p-8">
        <p className="eyebrow text-primary">Digitial Aarambh · Agency Workspace</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl xl:text-5xl">
          {founder ? "Founder Dashboard" : "Team Dashboard"}
        </h1>
        <p className="mt-4 max-w-xl text-muted-foreground">
          {founder
            ? "Manage clients, follow up with leads and plan the team's next work."
            : "See your assigned work, deadlines and upcoming content in one place."}
        </p>
      </section>
      {founder && <section className="grid gap-3 sm:grid-cols-2" aria-label="Choose a dashboard">
        <Link to="/" className="rounded-2xl border bg-card p-5 shadow-card"><BriefcaseBusiness className="mb-2 size-6 text-primary"/><h2 className="text-lg font-semibold">Agency Dashboard</h2><p className="text-sm text-muted-foreground">Members, clients, sales, and operations (current page)</p></Link>
        <Link to="/intern-overview" className="rounded-2xl border bg-card p-5 shadow-card hover:border-primary"><GraduationCap className="mb-2 size-6 text-primary"/><h2 className="text-lg font-semibold">Intern & Combined Workforce</h2><p className="text-sm text-muted-foreground">Founder-only, read-only view from both Supabase projects</p></Link>
      </section>}
      <UrgentWork />
      {founder ? (
        <FounderAttendance founderId={user.id} />
      ) : (
        role === "member" && <OfficeAttendance memberId={user.id} />
      )}
      {!founder && <MyRoleAndDepartment />}
      {!founder && <MyDailyPlanSummary />}
      <LeaveApplications founder={founder} />
      {founder && <FounderDailyPlans />}
      {founder && <TeamClassifications />}
      {founder ? <FounderInbox /> : <SubmitToFounder />}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Workspace modules">
        {modules
          .filter((module) => founder || isShared(module))
          .map((module) => {
            const meta = moduleMeta[module];
            return (
              <Link
                to="/ops/$module"
                params={{ module }}
                key={module}
                className="rounded-2xl border bg-card p-4 shadow-card sm:p-5 transition hover:border-primary focus-visible:ring-2 focus-visible:ring-ring"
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
      {role !== null && <DepartmentSalesReport founder={founder} />}
      {founder && <TeamWorkDashboard />}
    </div>
  );
}
