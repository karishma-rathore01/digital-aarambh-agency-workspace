import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createWorkspaceSalesActivity, listWorkspaceSalesActivity } from "@/lib/workspace-mvp.functions";
import { salesActivitySchema, salesActivities, type SalesActivityRecord } from "@/lib/workspace-mvp";

const names: Record<string,string> = {
  new_call:"New Call", follow_up:"Follow Up", interested:"Interested Client",
  not_interested:"Not Interested", no_response:"No Response", details_shared:"Details Shared",
};
const style = "min-h-11 w-full rounded-md border bg-background px-3 text-sm";
export function SalesActivityTracker({founder}:{founder:boolean}) {
  const [month,setMonth] = useState(() => format(new Date(),"yyyy-MM"));
  const [person,setPerson] = useState("");
  const [day,setDay] = useState("");
  const [validation,setValidation] = useState("");
  const client = useQueryClient();
  const get = useServerFn(listWorkspaceSalesActivity);
  const create = useServerFn(createWorkspaceSalesActivity);
  const key = ["sales-activity",month,founder];
  const query = useQuery({queryKey:key,queryFn:()=>get({data:{month}}),retry:false});
  const add = useMutation({mutationFn:create,onSuccess:()=>client.invalidateQueries({queryKey:["sales-activity"]})});
  const entries = (query.data ?? []) as SalesActivityRecord[];
  const filtered = entries.filter((entry)=>(!founder || !person || entry.member_id===person) && (!day || entry.activity_date===day));
  const users = [...new Map(entries.map((entry)=>[entry.member_id,entry.posted_by])).entries()];
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries([...new FormData(form).entries()].filter(([,value])=>String(value).trim()));
    const parsed = salesActivitySchema.safeParse(values);
    if (!parsed.success) return setValidation(parsed.error.issues[0]?.message ?? "Check all fields.");
    setValidation("");
    add.mutate({data:parsed.data},{onSuccess:()=>form.reset()});
  }
  return <section className="space-y-4 rounded-xl border bg-card p-4" aria-label="Daily Sales Activity">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Daily Sales Activity</h2>
        <p className="text-sm text-muted-foreground">{founder ? "Team-wide register with posted-by names" : "Your daily call and follow-up history"}</p></div>
      <div className="flex flex-wrap gap-2">
        <Input aria-label="Sales month" type="month" className="w-44" value={month} onChange={(e)=>{setMonth(e.target.value);setDay("");}}/>
        <Input aria-label="Filter by date" type="date" className="w-44" value={day} onChange={(e)=>setDay(e.target.value)} />
        {founder && <select aria-label="Filter by member" className={style} value={person} onChange={(e)=>setPerson(e.target.value)}>
          <option value="">All members</option>{users.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>}
      </div>
    </div>
    <form onSubmit={submit} className="grid gap-3 rounded-lg bg-secondary/30 p-3 sm:grid-cols-2 xl:grid-cols-3">
      <div><Label htmlFor="sales-customer">Client / business name</Label><Input id="sales-customer" name="customer_name" required maxLength={160}/></div>
      <div><Label htmlFor="sales-contact">Contact information</Label><Input id="sales-contact" name="contact" maxLength={250}/></div>
      <div><Label htmlFor="sales-date">Activity date</Label><Input id="sales-date" name="activity_date" type="date" required defaultValue={format(new Date(),"yyyy-MM-dd")}/></div>
      <div><Label htmlFor="sales-activity">Activity</Label><select id="sales-activity" name="activity" className={style} required>{salesActivities.map((activity)=><option key={activity} value={activity}>{names[activity]}</option>)}</select></div>
      <div><Label htmlFor="sales-next">Next follow-up</Label><Input id="sales-next" name="next_follow_up" type="date"/></div>
      <div className="sm:col-span-2 xl:col-span-3"><Label htmlFor="sales-remarks">Follow-up notes / remarks</Label><textarea id="sales-remarks" name="remarks" maxLength={2000} rows={2} className={`${style} p-2`} placeholder="What was discussed, next action, or reason for no response?"/></div>
      {(validation || add.isError) && <p role="alert" className="text-sm text-destructive sm:col-span-2">{validation || "Unable to save sales entry."}</p>}
      <Button type="submit" disabled={add.isPending}>{add.isPending ? "Saving…" : "Save daily entry"}</Button>
    </form>
    {query.isLoading && <p role="status">Loading sales history…</p>}
    {query.isError && <p role="alert" className="text-destructive">Could not load sales history. Check the database migration.</p>}
    <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[850px] border-collapse text-left text-sm">
      <thead className="bg-secondary/60"><tr>{["Date","Posted by","Client","Contact","Activity","Follow-up date","Remarks"].map((head)=><th key={head} className="border-b p-3 font-semibold">{head}</th>)}</tr></thead>
      <tbody>{filtered.map((entry)=><tr key={entry.id} className="even:bg-secondary/20">
        <td className="border-b p-3 whitespace-nowrap">{entry.activity_date}</td><td className="border-b p-3">{entry.posted_by}</td>
        <td className="border-b p-3">{entry.customer_name}</td><td className="border-b p-3">{entry.contact || "—"}</td>
        <td className="border-b p-3 whitespace-nowrap">{names[entry.activity]}</td><td className="border-b p-3">{entry.next_follow_up || "—"}</td>
        <td className="border-b p-3 whitespace-pre-wrap min-w-60">{entry.remarks || "—"}</td>
      </tr>)}{!filtered.length && !query.isLoading && <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">No entries for this month.</td></tr>}</tbody>
    </table></div>
  </section>;
}
