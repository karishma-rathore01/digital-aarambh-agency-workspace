import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { FounderInbox, SubmitToFounder } from "@/components/workspace/founder-submissions";
import {
  FounderAttendance,
  MonthlyAttendanceReport,
} from "@/components/workspace/founder-attendance";
import { OfficeAttendance } from "@/components/workspace/office-attendance";
import { OfficeNetwork } from "@/components/workspace/office-network";
import { TeamWorkDashboard, UrgentWork } from "@/components/workspace/team-operations-dashboard";
import { moduleMeta } from "@/components/workspace/module-meta";
import {
  LeaveApplications,
  MyDailyPlanSummary,
  TeamClassifications,
  FounderDailyPlans,
  MyRoleAndDepartment,
  DepartmentSalesReport,
  useSalesAccess,
} from "@/components/workspace/daily-work-and-leave";
import { useWorkspaceRole } from "@/components/workspace/workspace-role";
import { isShared, modules } from "@/lib/workspace-mvp";
import { useAccountProfile } from "@/components/workspace/account-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CommandCenter } from "@/components/workspace/command-center";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({ meta: [{ title: "Command centre · Digital Aarambh" }] }),
  component: Index,
});
function Index() {
  const role = useWorkspaceRole();
  const founder = role === "founder";
  const { user } = getRouteApi("/_authenticated").useRouteContext();
  const profile = useAccountProfile();
  const sales = useSalesAccess();
  // Members outside sales have no reports, so they do not get an empty tab.
  const showReports = founder || sales.allowed;
  const [tab, setTab] = useState("overview");
  const firstName = profile.data?.fullName?.trim().split(/\s+/)[0];
  const today = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 xl:px-8 xl:py-7">
      <section className="workspace-hero">
        <div className="relative max-w-xl">
          <p className="text-sm opacity-80">{today}</p>
          <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">
            {firstName ? `Welcome, ${firstName}` : "Welcome"}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed opacity-85 sm:text-base">
            {founder
              ? "Delivery, people and clients at a glance."
              : "Your attendance, today's work and agency updates."}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/ops/$module" params={{ module: "tasks" }} className="workspace-hero-action">
              Open tasks
            </Link>
            <button
              type="button"
              className="workspace-hero-secondary"
              onClick={() => setTab("people")}
            >
              {founder ? "Attendance and team" : "My day"}
            </button>
            {!founder && showReports && (
              <button
                type="button"
                className="workspace-hero-secondary"
                onClick={() => setTab("reports")}
              >
                Sales report
              </button>
            )}
          </div>
        </div>
      </section>
      {role === "member" && (
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <OfficeAttendance memberId={user.id} />
          <OfficeNetwork userId={user.id} />
        </div>
      )}
      <Tabs value={tab} onValueChange={setTab} className="min-w-0">
        <TabsList className="workspace-tabs">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="people">{founder ? "People" : "My day"}</TabsTrigger>
          <TabsTrigger value="inbox">Inbox and leave</TabsTrigger>
          {showReports && (
            <TabsTrigger value="reports">{founder ? "Reports" : "Sales"}</TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="overview" className="workspace-tab-content">
          <CommandCenter />
          <UrgentWork />
          <section aria-label="Workspace modules">
            <h2 className="mb-3 text-lg font-semibold">Quick access</h2>
            <div className="quick-grid">
              {modules
                .filter((module) => founder || isShared(module))
                .map((module) => {
                  const meta = moduleMeta[module];
                  return (
                    <Link
                      to="/ops/$module"
                      params={{ module }}
                      key={module}
                      className="workspace-quick"
                    >
                      <span className="workspace-icon">
                        <meta.icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold">{meta.label}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {meta.description}
                        </p>
                      </div>
                    </Link>
                  );
                })}
            </div>
          </section>
        </TabsContent>
        <TabsContent value="people" className="workspace-tab-content">
          {founder && <FounderAttendance founderId={user.id} />}
          {founder && <MonthlyAttendanceReport founderId={user.id} />}
          {founder && <OfficeNetwork userId={user.id} />}
          {!founder && <MyRoleAndDepartment />}
          {!founder && <MyDailyPlanSummary />}
          {founder && <FounderDailyPlans />}
          {founder && <TeamClassifications />}
        </TabsContent>
        <TabsContent value="inbox" className="workspace-tab-content">
          <LeaveApplications founder={founder} />
          {founder ? <FounderInbox /> : <SubmitToFounder />}
        </TabsContent>
        <TabsContent value="reports" className="workspace-tab-content">
          {!founder && (
            <div className="workspace-panel flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Priority clients</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add prospects and keep their follow-up dates.
                </p>
              </div>
              <Link to="/ops/$module" params={{ module: "pipeline" }} className="workspace-link-button">
                Open sales
              </Link>
            </div>
          )}
          {role !== null && <DepartmentSalesReport founder={founder} />}
          {founder && <TeamWorkDashboard />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
