import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listWorkspaceDailySales, saveWorkspaceDailySales, listWorkspaceSalesActivity,
} from "@/lib/workspace-mvp.functions";
import {
  dailySalesReportSchema, type DailySalesReport, type DailySalesReportInput,
  type SalesActivityRecord,
} from "@/lib/workspace-mvp";

type CountField = "new_calls" | "interested" | "not_interested" | "no_response" | "details_shared";
const countFields: Array<{key:CountField; label:string}> = [
  {key:"new_calls",label:"New Calls"},
  {key:"interested",label:"Interested Clients"},
  {key:"not_interested",label:"Not Interested"},
  {key:"no_response",label:"No Response"},
  {key:"details_shared",label:"Details Shared"},
];
type FollowUp = DailySalesReportInput["follow_ups"][number];
const emptyFollowUp = (): FollowUp => ({customer_name:"",next_follow_up:"",remarks:""});
const emptyCounts = (): Record<CountField,number> => ({new_calls:0,interested:0,not_interested:0,no_response:0,details_shared:0});
const today = () => format(new Date(),"yyyy-MM-dd");

export function SalesActivityTracker({founder}:{founder:boolean}) {
  const [month,setMonth] = useState(() => format(new Date(),"yyyy-MM"));
  const [day,setDay] = useState("");
  const [person,setPerson] = useState("");
  const [reportDate,setReportDate] = useState(today);
  const [counts,setCounts] = useState(emptyCounts);
  const [followUps,setFollowUps] = useState<FollowUp[]>([]);
  const [validation,setValidation] = useState("");
  const cache = useQueryClient();
  const list = useServerFn(listWorkspaceDailySales);
  const save = useServerFn(saveWorkspaceDailySales);
  const listLegacy = useServerFn(listWorkspaceSalesActivity);
  const query = useQuery({queryKey:["daily-sales",month,founder],queryFn:()=>list({data:{month}}),retry:false});
  const legacy = useQuery({queryKey:["sales-activity",month,founder],queryFn:()=>listLegacy({data:{month}}),retry:false});
  const mutation = useMutation({mutationFn:save,onSuccess:()=>cache.invalidateQueries({queryKey:["daily-sales"]})});
  const rows = useMemo(() => (query.data ?? []) as DailySalesReport[], [query.data]);
  const selected = rows.filter((row)=>(!founder || !person || person===row.member_id) && (!day || row.report_date===day));
  const people = [...new Map(rows.map((row)=>[row.member_id,row.posted_by])).entries()];
  const oldEntries = (legacy.data ?? []) as SalesActivityRecord[];

  // Load one's previous report when selecting a date; Founder can view others but never edit them.
  useEffect(() => {
    const own = rows.find((row)=>row.report_date===reportDate && (!founder || row.member_id===person));
    if (!founder && own) {
      setCounts(Object.fromEntries(countFields.map(({key})=>[key,own[key]])) as Record<CountField,number>);
      setFollowUps(own.follow_ups.map((follow)=>({...follow})));
    } else if (!founder) {
      setCounts(emptyCounts());
      setFollowUps([]);
    }
  },[reportDate,rows,founder,person]);

  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = {report_date:reportDate,...counts,follow_ups:followUps};
    const parsed = dailySalesReportSchema.safeParse(payload);
    if (!parsed.success) return setValidation(parsed.error.issues[0]?.message ?? "Check your entries.");
    setValidation("");
    mutation.mutate({data:parsed.data});
  }

  return <section className="workspace-panel space-y-5" aria-label="Daily Sales Report">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Daily Sales Report</h2>
        <p className="text-sm text-muted-foreground">{founder ? "All members' daily reports with posted-by names" : "Your daily numeric entry, dated follow-ups and past reports"}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input aria-label="Sales month" type="month" className="w-44" value={month} onChange={(e)=>{setMonth(e.target.value);setDay("");}} />
        <Input aria-label="Filter sales date" type="date" className="w-44" value={day} onChange={(e)=>setDay(e.target.value)}/>
        {founder && <select aria-label="Filter sales employee" className="min-h-11 rounded-md border bg-background px-2" value={person} onChange={(e)=>setPerson(e.target.value)}>
          <option value="">All employees</option>
          {people.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>}
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-3">{[{label:"New calls",value:selected.reduce((sum,row)=>sum+row.new_calls,0)},{label:"Interested",value:selected.reduce((sum,row)=>sum+row.interested,0)},{label:"Follow-ups",value:selected.reduce((sum,row)=>sum+row.follow_ups.length,0)}].map(metric=><div key={metric.label} className="module-metric"><div><p className="text-xs font-semibold text-muted-foreground">{metric.label}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{query.isError?"—":query.isPending?"…":metric.value}</p><p className="text-xs text-muted-foreground">Selected reporting period</p></div></div>)}</div>
    {!founder && <form onSubmit={submit} className="module-create space-y-4 rounded-xl border bg-background p-4">
      <div className="max-w-xs space-y-1">
        <Label htmlFor="sales-report-date">Report date</Label>
        <Input id="sales-report-date" type="date" required value={reportDate} onChange={(e)=>{setReportDate(e.target.value);if(e.target.value) setMonth(e.target.value.slice(0,7));setValidation("");}}/>
        <p className="text-xs text-muted-foreground">Saving the same date updates your existing report.</p>
      </div>
      <div className="overflow-x-auto rounded-md border bg-background">
        <table className="w-full min-w-[420px] text-sm">
          <thead><tr className="bg-secondary/60"><th className="p-3 text-left">Daily activity</th><th className="p-3 text-left">Number</th></tr></thead>
          <tbody>{countFields.map(({key,label})=><tr key={key} className="border-t">
            <th scope="row" className="p-3 text-left font-medium">{label}</th>
            <td className="p-2"><Input aria-label={label} type="number" min={0} max={100000} step={1} required value={counts[key]}
              onChange={(e)=>setCounts((prev)=>({...prev,[key]:e.target.value===""?0:Number(e.target.value)}))}/></td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Follow Ups · {followUps.length}</h3>
          <Button type="button" variant="outline" disabled={followUps.length>=100} onClick={()=>setFollowUps((prev)=>[...prev,emptyFollowUp()])}>+ Add follow-up</Button>
        </div>
        {followUps.map((row,index)=><div key={index} className="grid gap-2 rounded-md border bg-background p-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor={`follow-client-${index}`}>Client name</Label>
            <Input id={`follow-client-${index}`} value={row.customer_name} maxLength={160} required onChange={(e)=>setFollowUps((prev)=>prev.map((item,i)=>i===index?{...item,customer_name:e.target.value}:item))}/></div>
          <div className="space-y-1"><Label htmlFor={`follow-date-${index}`}>Next follow-up date</Label>
            <Input id={`follow-date-${index}`} type="date" value={row.next_follow_up} required onChange={(e)=>setFollowUps((prev)=>prev.map((item,i)=>i===index?{...item,next_follow_up:e.target.value}:item))}/></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor={`follow-notes-${index}`}>Follow-up details / next action</Label>
            <textarea id={`follow-notes-${index}`} className="min-h-20 w-full rounded-md border bg-background p-2 text-sm" required maxLength={2000} value={row.remarks}
              onChange={(e)=>setFollowUps((prev)=>prev.map((item,i)=>i===index?{...item,remarks:e.target.value}:item))}/></div>
          <Button type="button" variant="outline" onClick={()=>setFollowUps((prev)=>prev.filter((_,i)=>i!==index))}>Remove follow-up</Button>
        </div>)}
        {!followUps.length && <p className="text-sm text-muted-foreground">No follow-ups for this day.</p>}
      </div>
      {(validation || mutation.isError) && <p role="alert" className="text-sm text-destructive">{validation || "Unable to save daily report."}</p>}
      {mutation.isSuccess && <p role="status" className="text-sm text-muted-foreground">Daily report saved.</p>}
      <Button type="submit" disabled={mutation.isPending}>{mutation.isPending?"Saving…":"Save Daily Report"}</Button>
    </form>}

    {query.isLoading && <p role="status">Loading daily sales reports…</p>}
    {query.isError && <p role="alert" className="text-sm text-destructive">Could not load daily reports. Check the new SQL migration.</p>}
    <div className="module-table overflow-x-auto rounded-xl border"><table className="w-full min-w-[950px] border-collapse text-left text-sm">
      <thead className="bg-secondary/60"><tr>{["Date","Posted by","New Calls","Follow Ups","Interested","Not Interested","No Response","Details Shared","Follow-up details"].map((name)=><th key={name} className="border-b p-3 font-semibold">{name}</th>)}</tr></thead>
      <tbody>{selected.map((row)=><tr key={row.id} className="even:bg-secondary/20">
        <td className="border-b p-3 whitespace-nowrap">{row.report_date}</td><td className="border-b p-3">{row.posted_by}</td>
        <td className="border-b p-3">{row.new_calls}</td><td className="border-b p-3">{row.follow_ups.length}</td>
        <td className="border-b p-3">{row.interested}</td><td className="border-b p-3">{row.not_interested}</td>
        <td className="border-b p-3">{row.no_response}</td><td className="border-b p-3">{row.details_shared}</td>
        <td className="border-b p-3 min-w-64">{row.follow_ups.length ? <details><summary className="cursor-pointer">View {row.follow_ups.length} follow-ups</summary>
          <div className="mt-2 space-y-2">{row.follow_ups.map((follow,i)=><p key={i} className="whitespace-pre-wrap"><strong>{follow.customer_name}</strong> · {follow.next_follow_up}<span className="block">{follow.remarks}</span></p>)}</div>
        </details>:"—"}</td>
      </tr>)}{!selected.length && !query.isLoading && <tr><td colSpan={9} className="p-4 text-center text-muted-foreground">No daily reports for this selection.</td></tr>}</tbody>
    </table></div>
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-medium">Earlier sales activity entries (historical records)</summary>
      <p className="my-2 text-xs text-muted-foreground">Records entered before the daily numeric report upgrade are retained separately.</p>
      {legacy.isError && <p role="alert" className="text-sm text-destructive">Could not load earlier activity entries.</p>}
      <div className="max-h-80 overflow-auto"><table className="w-full min-w-[650px] text-left text-sm">
        <thead><tr>{["Date","Posted by","Client","Activity","Next follow-up","Remarks"].map((name)=><th key={name} className="border-b p-2">{name}</th>)}</tr></thead>
        <tbody>{oldEntries.filter((row)=>(!founder || !person || row.member_id===person) && (!day || row.activity_date===day)).map((row)=><tr key={row.id}>
          <td className="border-b p-2">{row.activity_date}</td><td className="border-b p-2">{row.posted_by}</td>
          <td className="border-b p-2">{row.customer_name}</td><td className="border-b p-2">{row.activity.replaceAll("_"," ")}</td>
          <td className="border-b p-2">{row.next_follow_up || "—"}</td><td className="border-b p-2 whitespace-pre-wrap">{row.remarks || "—"}</td>
        </tr>)}</tbody>
      </table></div>
    </details>
  </section>;
}
