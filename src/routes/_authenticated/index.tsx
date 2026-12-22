import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useState } from "react";
import { FounderInbox, SubmitToFounder } from "@/components/workspace/founder-submissions";
import { FounderAttendance, OfficeAttendance, OfficeNetworkSetup } from "@/components/workspace/office-attendance";
import {
  ArrowUpRight,
  ShieldCheck,
  CalendarDays,
  LayoutGrid,
  Users,
  Inbox,
  ChartNoAxesColumn,
} from "lucide-react";
import { TeamWorkDashboard, UrgentWork } from "@/components/workspace/team-operations-dashboard";
import { moduleMeta } from "@/components/workspace/module-meta";
import {
  LeaveApplications,
  MyDailyPlanSummary,
  TeamClassifications,
  FounderDailyPlans,
  MyRoleAndDepartment,
  DepartmentSalesReport,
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
        <div className="relative z-10 max-w-2xl">
          <p className="flex items-center gap-2 text-xs font-medium opacity-80">
            <CalendarDays className="size-4" /> {today} · IST
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl xl:text-5xl">
            {firstName ? `Welcome, ${firstName}.` : "Your agency command centre."}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed opacity-85 sm:text-base">
            {founder
              ? "Lead the agency with clarity. Stay on top of delivery, people and client operations."
              : "Your work, priorities and agency updates — all in one place."}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              className="workspace-hero-action"
              onClick={() => setTab("people")}
            >
              {" "}
              {founder ? "Team operations" : "My daily work"} <ArrowUpRight className="size-4" />
            </button>
            <Link
              to="/ops/$module"
              params={{ module: "tasks" }}
              className="workspace-hero-secondary"
            >
              Open tasks <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
        <div className="relative z-10 flex items-center gap-2 self-start rounded-full border border-current/20 px-3 py-2 text-xs font-semibold">
          <ShieldCheck className="size-4" />
          {founder ? "Founder access" : "Team access"}
        </div>
      </section>
{(role === "member" || founder) && (
  <OfficeAttendance memberId={user.id} />
)}
      <Tabs value={tab} onValueChange={setTab} className="min-w-0">
        <TabsList className="workspace-tabs">
          <TabsTrigger value="overview">
            <LayoutGrid className="size-4" /> Overview
          </TabsTrigger>
          <TabsTrigger value="people">
            <Users className="size-4" /> {founder ? "People" : "My day"}
          </TabsTrigger>
          <TabsTrigger value="inbox">
            <Inbox className="size-4" /> Inbox & leave
          </TabsTrigger>
          <TabsTrigger value="reports">
            <ChartNoAxesColumn className="size-4" /> Reports
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="workspace-tab-content">
          <CommandCenter />
          <UrgentWork />
          <section aria-label="Workspace modules">
            <h2 className="mb-3 text-lg font-semibold">Quick access</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {modules
                .filter((module) => founder || isShared(module))
                .map((module) => {
                  const meta = moduleMeta[module];
                  return (
                    <Link
                      to="/ops/$module"
                      params={{ module }}
                      key={module}
                      className="workspace-quick group"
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
                      <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                    </Link>
                  );
                })}
            </div>
          </section>
        </TabsContent>
        <TabsContent value="people" className="workspace-tab-content">
          {founder && <OfficeNetworkSetup founderId={user.id} />}
          {founder && <FounderAttendance founderId={user.id} />}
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
          {role !== null && <DepartmentSalesReport founder={founder} />}
          {founder && <TeamWorkDashboard />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
