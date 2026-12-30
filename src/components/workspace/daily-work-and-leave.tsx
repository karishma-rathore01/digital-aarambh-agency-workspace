import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Check, ClipboardList, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RecordMenu } from "./record-menu";
import { useWorkspaceRole } from "./workspace-role";
import { SalesActivityTracker } from "./sales-activity-tracker";
import {
  getMyDailyWork, getMyDailyPlanHistory, submitMyDailyPlan, getFounderDailyPlans, getWorkspaceLeaveRequests, requestWorkspaceLeave,
  reviewWorkspaceLeave, deleteWorkspaceLeave, getWorkspacePeopleClassifications, saveWorkspaceMemberClassification,
} from "@/lib/workspace-mvp.functions";
import { indiaAttendanceDate, dailyPlanSchema, leaveRequestSchema, memberClassificationSchema } from "@/lib/workspace-mvp";

export const seniorities = [
  ["lead_member", "Lead Member"], ["team_member", "Team Member"], ["intern", "Intern"],
] as const;
export const departments = [
  ["video_editor", "Video Editor"], ["web_it_developer", "Web/IT Developer"],
  ["sales_marketing", "Sales & Marketing"], ["graphic_designer", "Graphic Designer"],
] as const;
export const nameFor = (value: string | undefined, list: readonly (readonly [string,string])[]) =>
  list.find(([key])=>key===value)?.[1] ?? "Not specified";

export function useMemberWork(enabled: boolean) {
  const fn = useServerFn(getMyDailyWork);
  return useQuery({ queryKey: ["daily-member-work"], queryFn: () => fn(), enabled,
    refetchInterval: 45_000, refetchOnWindowFocus: true, retry: false });
}

/** Lead members, team members and interns in Sales & Marketing all get the sales tools. */
export function useSalesAccess() {
  const role = useWorkspaceRole();
  const query = useMemberWork(role === "member");
  return {
    query,
    allowed: role === "founder" || query.data?.classification?.department === "sales_marketing",
  };
}

// The server applies the same department check. Never fail silently: say why it is missing.
export function DepartmentSalesReport({ founder }: { founder: boolean }) {
  const { query, allowed } = useSalesAccess();
  if (founder) return <SalesActivityTracker founder />;
  if (allowed) return <SalesActivityTracker founder={false} />;
  return <section className="workspace-panel space-y-3" aria-label="Daily Sales Report">
    <h2 className="text-lg font-semibold">Daily Sales Report</h2>
    {query.isPending
      ? <p role="status" className="text-sm text-muted-foreground">Loading your sales report…</p>
      : query.isError
        ? <>
            <p role="alert" className="text-sm text-destructive">Your sales report could not be loaded.</p>
            <Button type="button" variant="outline" onClick={()=>void query.refetch()}>Try again</Button>
          </>
        : <p className="text-sm text-muted-foreground">Daily sales reports are for Sales &amp; Marketing. If you work in sales, ask the Founder to set your department under People.</p>}
  </section>;
}

export function TaskNotificationBell() {
  const role = useWorkspaceRole();
  const query = useMemberWork(role === "member");
  const [open, setOpen] = useState(false);
  if (role !== "member") return null;
  const pending = query.data?.pending ?? [];
  const content = <>
    <p className="mb-2 font-semibold">Pending assignments ({pending.length})</p>
    {query.isError && <p className="text-sm text-destructive">Could not load tasks. Try refreshing.</p>}
    {!pending.length && !query.isError && <p className="text-sm text-muted-foreground">No pending tasks.</p>}
    {pending.map(task=><div key={task.id} className="min-w-0 border-t py-3 text-sm">
      <p className="break-words font-medium">{task.title}</p>
      <p className="break-words text-xs text-muted-foreground">{task.due_on ? `Due ${task.due_on}` : "No due date"}</p>
    </div>)}
    <Link to="/ops/$module" params={{module:"tasks"}} onClick={()=>setOpen(false)} className="mt-2 block min-h-11 py-3 text-sm font-semibold text-primary">Open tasks & history</Link>
  </>;
  return <div className="relative shrink-0">
    <Button type="button" variant="ghost" size="icon" className="relative size-10"
      aria-label={`Pending tasks: ${pending.length}`} aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Bell className="size-4" />
      {pending.length > 0 && <span className="absolute right-0 top-0 rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-destructive-foreground">{pending.length}</span>}
    </Button>
    {open && <div className="fixed inset-x-2 top-16 z-50 max-h-[calc(100dvh-5rem)] min-w-0 overflow-y-auto rounded-xl border bg-popover p-4 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:max-h-96 sm:w-80">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Task notifications</span>
        <Button type="button" variant="ghost" size="sm" className="min-h-9" onClick={()=>setOpen(false)} aria-label="Close notifications">Close</Button>
      </div>
      {content}
    </div>}
  </div>;
}

export function MyDailyPlanSummary() {
  const query=useMemberWork(true);
  const client=useQueryClient();
  const save=useServerFn(submitMyDailyPlan);
  const [draft,setDraft]=useState("");
  const mutation=useMutation({mutationFn:async()=>{
    const parsed=dailyPlanSchema.parse({tasks:draft.split("\n").map(x=>x.trim()).filter(Boolean)});
    await save({data:parsed});
  },onSuccess:async()=>{await Promise.all([client.invalidateQueries({queryKey:["daily-member-work"]}),client.invalidateQueries({queryKey:["workspace-mvp"]}),client.invalidateQueries({queryKey:["daily-plan-history"]})]);}});
  if(!query.data?.clocked_in||!query.data.plan) return null;
  return <section className="space-y-2 workspace-panel">
    <h2 className="flex items-center gap-2 font-semibold"><ClipboardList className="size-4"/> Today's submitted work plan</h2>
    <ul className="list-inside list-disc text-sm">{query.data.plan.map((x,i)=><li key={i}>{x}</li>)}</ul>
    <details><summary className="cursor-pointer text-sm text-primary">Edit today's plan</summary>
      <form onSubmit={e=>{e.preventDefault();mutation.mutate();}} className="mt-2 space-y-2">
        <Label>One task per line</Label><Textarea rows={4} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={query.data.plan.join("\n")}/>
        <Button type="submit" disabled={mutation.isPending||!draft.trim()}>Save revised plan</Button>
        {mutation.isError&&<p className="text-sm text-destructive">Please add 1–20 valid tasks.</p>}
      </form>
    </details>
  </section>;
}

// Historical plans predate the task-sync upgrade; display them even when no
// corresponding workspace_tasks records existed at the time of submission.
export function MyDailyPlanHistory() {
  const fn=useServerFn(getMyDailyPlanHistory);
  const [month,setMonth]=useState(()=>indiaAttendanceDate().slice(0,7));
  const query=useQuery({queryKey:["daily-plan-history",month],queryFn:()=>fn({data:{month}}),retry:false});
  return <section className="min-w-0 space-y-3 workspace-panel">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">My daily task plan history</h2>
      <Input type="month" aria-label="Work history month" value={month} max={indiaAttendanceDate().slice(0,7)}
        onChange={e=>setMonth(e.target.value)} className="w-full sm:w-48" />
    </div>
    {query.isPending && <p className="text-sm text-muted-foreground">Loading historical plans…</p>}
    {query.isError && <p className="text-sm text-destructive">Could not load work history.</p>}
    {query.data?.length===0 && <p className="text-sm text-muted-foreground">No submitted plans this month.</p>}
    <div className="max-h-96 space-y-2 overflow-y-auto">
      {query.data?.map(day=><article key={day.date} className="min-w-0 rounded-lg border p-3">
        <p className="font-semibold">{day.date}</p>
        <ul className="ml-5 list-disc space-y-1 text-sm">{day.tasks.map((title,index)=><li className="break-words" key={index}>{title}</li>)}</ul>
      </article>)}
    </div>
    <p className="text-xs text-muted-foreground">Tasks submitted after this upgrade also appear in the Tasks list above, with posting dates and due dates. Older submitted plans remain visible here.</p>
  </section>;
}

export function LeaveApplications({founder}:{founder:boolean}) {
  const client=useQueryClient();
  const list=useServerFn(getWorkspaceLeaveRequests);
  const request=useServerFn(requestWorkspaceLeave);
  const review=useServerFn(reviewWorkspaceLeave);
  const remove=useServerFn(deleteWorkspaceLeave);
  const query=useQuery({queryKey:["workspace-leaves",founder],queryFn:()=>list(),refetchInterval:45_000,retry:false});
  const add=useMutation({mutationFn:request,onSuccess:()=>client.invalidateQueries({queryKey:["workspace-leaves"]})});
  const decide=useMutation({mutationFn:review,onSuccess:async()=>{
    await client.invalidateQueries({queryKey:["workspace-leaves"]});
    await client.invalidateQueries({queryKey:["workspace-mvp"]});
  }});
  const deleteMutation=useMutation({mutationFn:remove,onSuccess:async()=>{
    await client.invalidateQueries({queryKey:["workspace-leaves"]});
    await client.invalidateQueries({queryKey:["workspace-mvp"]});
    await client.invalidateQueries({queryKey:["workspace-attendance"]});
  }});
  const [error,setError]=useState("");
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();const form=new FormData(event.currentTarget);
    const parsed=leaveRequestSchema.safeParse({start_date:form.get("start_date"),end_date:form.get("end_date"),reason:form.get("reason")});
    if(!parsed.success){setError(parsed.error.issues[0]?.message??"Check leave dates.");return;}
    setError("");add.mutate({data:parsed.data});
  }
  return <section className="space-y-4 workspace-panel md:p-5">
    <h2 className="text-xl font-semibold">{founder ? "Leave approvals" : "Apply for leave"}</h2>
    {!founder && <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
      <div><Label htmlFor="leave-start">From</Label><Input id="leave-start" name="start_date" type="date" required /></div>
      <div><Label htmlFor="leave-end">To</Label><Input id="leave-end" name="end_date" type="date" required /></div>
      <div className="sm:col-span-2"><Label htmlFor="leave-reason">Reason</Label><Textarea id="leave-reason" name="reason" minLength={5} maxLength={1000} required /></div>
      <Button className="sm:col-span-2" type="submit" disabled={add.isPending}>Submit leave application</Button>
      {(error||add.isError)&&<p role="alert" className="text-sm text-destructive sm:col-span-2">{error||(add.error instanceof Error?add.error.message:"Unable to submit leave request.")}</p>}
    </form>}
    <h3 className="font-semibold">{founder ? "Team applications" : "My applications"}</h3>
    {query.isPending&&<p className="text-sm text-muted-foreground">Loading applications…</p>}
    {query.isError&&<p className="text-sm text-destructive">Unable to load applications.</p>}
    {!query.isPending&&!query.isError&&query.data?.length===0&&<p className="text-sm text-muted-foreground">No leave applications.</p>}
    <div className="max-h-80 space-y-2 overflow-y-auto">
      {query.data?.map(item=><article key={item.id} className="rounded-lg border p-3 text-sm">
        <p className="font-semibold">{founder?`${item.name} · `:""}{item.start_date} – {item.end_date}</p>
        <p className="break-words">{item.reason}</p><p className="mt-1 capitalize text-muted-foreground">{item.status}</p>
        {founder&&<div className="mt-2"><RecordMenu
          name={`${item.name}'s leave`}
          highlight={item.status==="pending"}
          busy={(decide.isPending&&(decide.variables as {data:{id:string}}|undefined)?.data.id===item.id)||(deleteMutation.isPending&&(deleteMutation.variables as {data:{id:string}}|undefined)?.data.id===item.id)}
          groups={[
            item.status==="pending"&&{actions:[
              {label:"Approve leave",icon:Check,run:()=>decide.mutate({data:{id:item.id,decision:"approved"}})},
              {label:"Reject leave",icon:X,run:()=>decide.mutate({data:{id:item.id,decision:"rejected"}})},
            ]},
            {actions:[{label:"Delete",icon:Trash2,danger:true,run:()=>{
              const note=item.status==="approved"
                ? "This also removes the approved leave attendance for these dates if unchanged."
                : "This removes the leave request permanently.";
              if(window.confirm(`Delete ${item.name}'s leave (${item.start_date} – ${item.end_date})?\n${note}`))
                deleteMutation.mutate({data:{id:item.id}});
            }}]},
          ]}/></div>}
      </article>)}
    </div>
    {decide.isError&&<p role="alert" className="text-sm text-destructive">Could not review this leave. It may overlap recorded attendance.</p>}
    {deleteMutation.isError&&<p role="alert" className="text-sm text-destructive">Could not delete leave. Its attendance may have been edited. Review attendance before retrying.</p>}
  </section>;
}

export function TeamClassifications() {
  const client=useQueryClient();
  const list=useServerFn(getWorkspacePeopleClassifications);
  const save=useServerFn(saveWorkspaceMemberClassification);
  const query=useQuery({queryKey:["workspace-team-classifications"],queryFn:()=>list(),retry:false});
  const mutation=useMutation({mutationFn:save,onSuccess:()=>client.invalidateQueries({queryKey:["workspace-team-classifications"]})});
  return <section className="space-y-3 workspace-panel md:p-5">
    <h2 className="text-xl font-semibold">Team roles & departments</h2>
    <p className="text-xs text-muted-foreground">These are job classifications only, not security permissions.</p>
    {query.isError&&<p className="text-sm text-destructive">Unable to load members.</p>}
    {query.data?.map(person=><form key={person.member_id} className="grid gap-2 border-t pt-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end" onSubmit={e=>{
      e.preventDefault();const form=new FormData(e.currentTarget);
      const parsed=memberClassificationSchema.safeParse({member_id:person.member_id,seniority:form.get("seniority"),department:form.get("department")});
      if(parsed.success)mutation.mutate({data:parsed.data});
    }}>
      <p className="break-words text-sm font-medium">{person.name}</p>
      <label className="text-xs">Seniority
        <select name="seniority" key={person.seniority} defaultValue={person.seniority} className="mt-1 w-full rounded-md border bg-background p-2 text-sm">
          {seniorities.map(([key,value])=><option value={key} key={key}>{value}</option>)}
        </select>
      </label>
      <label className="text-xs">Department
        <select name="department" key={person.department} defaultValue={person.department} className="mt-1 w-full rounded-md border bg-background p-2 text-sm">
          {departments.map(([key,value])=><option value={key} key={key}>{value}</option>)}
        </select>
      </label>
      <Button type="submit" size="sm" disabled={mutation.isPending}>Save</Button>
    </form>)}
    {mutation.isError&&<p className="text-sm text-destructive">Could not save team role.</p>}
  </section>;
}

export function FounderDailyPlans() {
  const list=useServerFn(getFounderDailyPlans);
  const [date,setDate]=useState(()=>indiaAttendanceDate());
  const query=useQuery({queryKey:["founder-daily-plans",date],queryFn:()=>list({data:{date}}),refetchInterval:60_000,retry:false});
  return <section className="space-y-3 workspace-panel md:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">Team daily work plans</h2>
      <Input aria-label="Select daily work date" type="date" max={indiaAttendanceDate()} value={date}
        onChange={event=>setDate(event.target.value)} className="w-auto" />
    </div>
    {query.isPending&&<p className="text-sm text-muted-foreground">Loading work plans…</p>}
    {query.isError&&<p className="text-sm text-destructive">Unable to load daily work plans.</p>}
    {query.data?.length===0&&<p className="text-sm text-muted-foreground">No daily plans submitted for this date.</p>}
    <div className="grid gap-3 md:grid-cols-2">
      {query.data?.map(row=><article key={row.member_id} className="rounded-lg border p-3">
        <p className="font-semibold">{row.name}</p>
        <ul className="ml-4 list-disc text-sm">{row.tasks.map((task,index)=><li key={index}>{task}</li>)}</ul>
      </article>)}
    </div>
  </section>;
}

export function MyRoleAndDepartment() {
  const query=useMemberWork(true);
  if(!query.data) return null;
  return <p className="rounded-lg border bg-card px-4 py-3 text-sm">
    <strong>My role:</strong> {query.data.classification
      ? `${nameFor(query.data.classification.seniority,seniorities)} · ${nameFor(query.data.classification.department,departments)}`
      : "Not assigned yet — Founder can set your role and department."}
  </p>;
}
