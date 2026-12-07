import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getFounderInternOverview } from "@/lib/intern-overview.functions";

export function FounderInternOverview() {
  const load = useServerFn(getFounderInternOverview);
  const query = useQuery({ queryKey: ["founder-intern-overview"], queryFn: () => load(), retry: false,
    refetchOnWindowFocus: false, staleTime: 60_000 });
  const data = query.data?.ok ? query.data.data : undefined;
  const errorCode = query.data && !query.data.ok ? query.data.code : query.isError ? "SERVER_REQUEST_FAILED" : undefined;
  return <main className="mx-auto max-w-6xl space-y-5 px-3 py-6 sm:px-6">
    <div className="rounded-2xl border bg-card p-5 sm:p-7">
      <p className="eyebrow text-primary">Digital Aarambh · Founder only</p>
      <h1 className="mt-2 text-3xl font-semibold">Combined Workforce</h1>
      <p className="mt-2 text-sm text-muted-foreground">Read-only · Agency and Intern Supabase projects. Intern attendance reflects {data?.date ?? "today"} (India).</p>
    </div>
    {query.isLoading && <p role="status">Loading workforce...</p>}
    {errorCode && <div role="alert" className="rounded-xl border border-destructive/30 p-4 text-sm text-destructive">
      Unable to load intern information. Diagnostic: <strong>{errorCode}</strong>. No records were changed.
    </div>}
    {data && <>
      <div className="grid grid-cols-3 gap-3">
        {[{label:"Agency members",count:data.agencyCount}, {label:"Interns",count:data.internCount}, {label:"Total records",count:data.people.length}].map(c =>
          <div key={c.label} className="rounded-xl border bg-card p-4"><p className="text-xs text-muted-foreground">{c.label}</p><p className="mt-2 text-2xl font-semibold">{c.count}</p></div>)}
      </div>
      <p className="text-xs text-muted-foreground">Counts are roster records from separate projects, not deduplicated people. Agency attendance and tasks are not yet merged into this report.</p>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[650px] text-left text-sm">
          <thead className="border-b bg-muted/50"><tr>{["Name", "Type", "Department", "Status", "Today", "Open intern tasks"].map(h=><th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>{data.people.map(p => <tr key={`${p.source}:${p.id}`} className="border-b last:border-0">
            <td className="p-3"><div className="font-medium">{p.name}</div><div className="text-xs text-muted-foreground">{p.email}</div></td>
            <td className="p-3 capitalize">{p.source === "intern" ? "Intern" : "Member"}</td>
            <td className="p-3">{p.department}</td><td className="p-3 capitalize">{p.status}</td>
            <td className="p-3">{p.presentToday === null ? "—" : p.presentToday ? "Present" : "No present record"}</td>
            <td className="p-3">{p.openTasks ?? "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </>}
  </main>;
}
