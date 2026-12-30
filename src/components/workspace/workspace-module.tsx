import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, Plus, Sparkles, Search, LayoutGrid, List, ChevronDown,
  FileText,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  assignWorkspaceItem,
  assignMultipleClients,
  createWorkspaceItem,
  listWorkspace,
  updateWorkspaceItem,
} from "@/lib/workspace-mvp.functions";
import {
  assignmentSchema,
  attendanceStatuses,
  attendanceTime,
  effectiveAttendanceStatus,
  indiaAttendanceDate,
  missingAttendanceClockOut,
  canUpdateStatus,
  categories,
  clientInformationLimit,
  channels,
  contentKinds,
  clientStatuses,
  contentStatuses,
  createSchema,
  isShared,
  isSchedule,
  memberCanCreate,
  scheduleStatuses,
  stages,
  updateSchema,
  type Choice,
  type Item,
  type Module,
  type WorkspaceView,
} from "@/lib/workspace-mvp";
import { festivalSources, festivalsForMonth, type Festival } from "@/lib/workspace-festivals";
import { moduleMeta } from "./module-meta";
import { useWorkspaceRole } from "./workspace-role";
import { ClientDetails } from "./client-details";
import { FounderAttendance } from "./founder-attendance";
import { AttendanceNote } from "./attendance-note";
import { MemberDetails } from "./member-details";
import { RecordMenu } from "./record-menu";
import { OfficeAttendance } from "./office-attendance";
import { OfficeNetwork } from "./office-network";
import { DeleteRecordButton } from "./delete-record-button";
import { DepartmentSalesReport, MyDailyPlanHistory } from "./daily-work-and-leave";
import { ModuleOverview } from "./module-overview";
import { TaskDirectory } from "./task-directory";
import { getRouteApi, Link } from "@tanstack/react-router";

const accountRoute = getRouteApi("/_authenticated");

const actions = {
  clients: "Add client",
  pipeline: "Add Priority Client",
  team: "Enable member",
  tasks: "Add task",
  calendar: "Plan content",
  shoots: "Schedule shoot",
  attendance: "Record attendance",
};
const choices = {
  clients: clientStatuses,
  pipeline: stages,
  tasks: [],
  calendar: contentStatuses,
  team: [],
  shoots: scheduleStatuses,
  attendance: [],
} as const;
const labels: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  in_review: "In review",
  half_day: "Half day",
};
const label = (value: string) => labels[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
const message = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");
const chooseClass =
  "min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-base sm:text-sm focus-visible:ring-2 focus-visible:ring-ring";

const savingId = (variables: unknown) =>
  (variables as { data?: { id?: string } } | undefined)?.data?.id;

export function WorkspaceModule({ module }: { module: Module }) {
  const role = useWorkspaceRole();
  const { user } = accountRoute.useRouteContext();
  const permitted = role === "founder" || (role === "member" && isShared(module));
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [open, setOpen] = useState(false);
  const [defaultAssignee,setDefaultAssignee]=useState("");
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [clientSearch, setClientSearch] = useState("");
  const [layout, setLayout] = useState<"grid"|"list">("grid");
  const [filter, setFilter] = useState("");
  const [bulkMember, setBulkMember] = useState("");
  const [bulkClients, setBulkClients] = useState<string[]>([]);
  const [showFestivals, setShowFestivals] = useState(true);
  const [attendanceDate, setAttendanceDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [attendanceNow, setAttendanceNow] = useState<Date | null>(null);
  useEffect(() => {
    if (module !== "attendance") return;
    const updateClock = () => setAttendanceNow(new Date());
    updateClock();
    const interval = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(interval);
  }, [module]);
  const [plannedFestival, setPlannedFestival] = useState<Festival | null>(null);
  const [validation, setValidation] = useState("");
  const client = useQueryClient();
  const list = useServerFn(listWorkspace);
  const create = useServerFn(createWorkspaceItem);
  const update = useServerFn(updateWorkspaceItem);
  const assign = useServerFn(assignWorkspaceItem);
  const bulkAssign = useServerFn(assignMultipleClients);
  const monthKey =
    module === "calendar" || module === "attendance" ? format(month, "yyyy-MM") : undefined;
  const currentAttendanceMonth = format(new Date(), "yyyy-MM");
  const todayAttendance = useQuery({
    queryKey: ["workspace-mvp", role, "attendance", currentAttendanceMonth, user.id],
    queryFn: () => list({ data: { module: "attendance", month: currentAttendanceMonth } }),
    // The primary query already fetches this month. Only fetch today's month separately
    // when the calendar is browsing a different month.
    enabled: permitted && module === "attendance" && monthKey !== currentAttendanceMonth,
    retry: false,
  });
  const query = useQuery({
    queryKey: ["workspace-mvp", role, module, monthKey, user.id],
    queryFn: () => list({ data: { module, month: monthKey } }),
    enabled: permitted,
    refetchInterval: 60_000,
    retry: false,
  });
  const refresh = async () => {
    // Never refetch unrelated modules after a small edit. Keep dependent views fresh.
    const keys: unknown[][] = [["workspace-mvp", role, module]];
    if (module === "attendance") keys.push(["workspace-mvp", "founder", "attendance-today"]);
    if (module === "calendar" || module === "shoots" || module === "clients")
      keys.push(["workspace-mvp", "client-details"]);
    if (module === "clients") {
      // The client dropdown changes in other modules after a client is added or assigned.
      keys.push(["workspace-mvp", "founder", "calendar"]);
      keys.push(["workspace-mvp", "founder", "tasks"]);
      keys.push(["workspace-mvp", "founder", "shoots"]);
    }
    await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
  };
  const add = useMutation({
    mutationFn: create,
    onSuccess: async () => {
      setOpen(false);
      toast.success("Record saved");
      await refresh();
    },
  });
  const change = useMutation({ mutationFn: update, onSuccess: async () => { toast.success("Record updated"); await refresh(); } });
  const assignment = useMutation({ mutationFn: assign, onSuccess: async () => { toast.success("Assignment saved"); await refresh(); } });
  const bulkAssignment = useMutation({
    mutationFn: bulkAssign,
    onSuccess: async () => {
      setBulkClients([]);
      await refresh();
    },
  });
  const meta = moduleMeta[module];
  const data = query.data;
  const needle = clientSearch.trim().toLowerCase();
  const visibleItems = (data?.items ?? []).filter(item => (!filter || item.status===filter) && (!needle || [item.title,item.detail,item.status,item.date,item.posted_at].some(value=>value?.toLowerCase().includes(needle))));
  const canCreate = data && (data.role === "founder" || memberCanCreate(module));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation("");
    const fields = [...new FormData(event.currentTarget).entries()].filter(([, value]) =>
      String(value).trim(),
    );
    const values: Record<string, unknown> = Object.fromEntries(fields);
    if (module === "calendar") {
      const raw = new FormData(event.currentTarget);
      values["channels"] = raw.getAll("channels").map(String);
      values["titles"] = String(values["titles"] ?? "").split("\n").map((v) => v.trim()).filter(Boolean);
      values["title"] = (values["titles"] as string[])[0] ?? "";
    }
    if (module === "pipeline") {
      values["titles"] = String(values["titles"] ?? "").split("\n").map((v) => v.trim()).filter(Boolean);
      values["title"] = (values["titles"] as string[])[0] ?? "";
    }
    if (module === "tasks") {
      values["titles"] = String(values["titles"] ?? "").split("\n").map((value) => value.trim()).filter(Boolean);
      values["client_ids"] = new FormData(event.currentTarget).getAll("client_ids").map(String);
      delete values["title"];
    }
    if (module === "tasks" || module === "clients") {
      values["assignee_ids"] = new FormData(event.currentTarget).getAll("assignee_ids").map(String);
    }
    const parsed = createSchema.safeParse({ ...values, module });
    if (!parsed.success)
      return setValidation(parsed.error.issues[0]?.message ?? "Check the form fields.");
    add.mutate({ data: parsed.data });
  }

  function planFestival(festival: Festival) {
    if (data?.role !== "founder" || open || add.isPending) return;
    setPlannedFestival(festival);
    setValidation("");
    add.reset();
    setOpen(true);
  }

  function renderItem(item: Item) {
    if (!data) return null;
    const isFounder = data.role === "founder";
    const options = (module === "pipeline" || module === "tasks" ? [] : choices[module]).filter((status) => {
      const parsed = updateSchema.safeParse({ module, id: item.id, status });
      return (
        parsed.success &&
        canUpdateStatus(data.role, parsed.data) &&
        !(
          data.role === "member" && isSchedule(module) && item.status === "cancelled"
        )
      );
    });
    const clientName = data.clients.find((c) => c.id === item.client_id)?.name;
    const assignee = data.people.find((p) => p.id === item.assignee_id)?.name;
    const assignees = item.assignee_ids?.map((id) => data.people.find((p) => p.id === id)?.name).filter(Boolean).join(", ");
    return (
      <article key={item.id} className="module-record min-w-0">
        <div className="flex min-w-0 items-center justify-between gap-2">
          {module !== "calendar" && <span className="workspace-icon shrink-0"><meta.icon className="size-4"/></span>}
          <h3 className="min-w-0 flex-1 break-words font-semibold">
            {module === "team" ? (
              <MemberDetails
                id={item.id}
                name={item.title}
                open={detailsId === item.id}
                onOpenChange={(next) => setDetailsId(next ? item.id : null)}
              />
            ) : module === "clients" ? (
              <ClientDetails
                id={item.id}
                title={item.title}
                founder={isFounder}
                open={detailsId === item.id}
                onOpenChange={(next) => setDetailsId(next ? item.id : null)}
              />
            ) : module === "attendance" ? (
              assignee || "My attendance"
            ) : (
              item.title
            )}
          </h3>
        </div>
        <p className="mt-1 break-words text-xs text-muted-foreground">
          {[
            module === "calendar" && item.detail ? label(item.detail) : item.detail,
            clientName,
            module === "attendance" ? null : (assignees || assignee),
            item.date && module !== "calendar" && module !== "tasks" ? item.date : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {module === "tasks" && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>Posted: {item.posted_at ? format(new Date(item.posted_at), "dd MMM yyyy") : "Date unavailable"}</span>
            {item.date && <span>Due: {format(new Date(`${item.date}T12:00:00`), "dd MMM yyyy")}</span>}
          </div>
        )}
        {item.status && module !== "pipeline" && module !== "tasks" && (
          <span className="mt-2 inline-block rounded-full bg-secondary px-2.5 py-1 text-xs font-medium">
            {label(item.status)}
          </span>
        )}
        {module === "attendance" && (item.clock_in_at || item.clock_out_at) && (
          <p className="mt-2 text-sm">
            {[
              item.clock_in_at && `In ${attendanceTime(item.clock_in_at)}`,
              item.clock_out_at && `Out ${attendanceTime(item.clock_out_at)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        {module !== "attendance" && (
          <div className="mt-3">
            <RecordMenu
              name={item.title}
              busy={
                (change.isPending && savingId(change.variables) === item.id) ||
                (assignment.isPending && savingId(assignment.variables) === item.id)
              }
              groups={[
                (module === "team" || module === "clients") && {
                  actions: [
                    {
                      label: module === "team" ? "Details, role and dates" : "Details, counts and notes",
                      icon: FileText,
                      run: () => setDetailsId(item.id),
                    },
                  ],
                },
                {
                  title: "Status",
                  actions: options.map((value) => ({
                    label: label(value),
                    current: value === item.status,
                    run: () => {
                      const parsed = updateSchema.safeParse({ module, id: item.id, status: value });
                      if (parsed.success) change.mutate({ data: parsed.data });
                    },
                  })),
                },
                isFounder &&
                  module === "pipeline" && {
                    title: "Assigned to",
                    actions: [{ id: null, name: "Unassigned" }, ...data.people].map((person) => ({
                      label: person.name,
                      current: (item.assignee_id ?? null) === person.id,
                      run: () =>
                        assignment.mutate({ data: { module, id: item.id, assignee_id: person.id } }),
                    })),
                  },
                (isFounder || module === "calendar") && {
                  actions: [
                    {
                      label: module === "team" ? "Remove access" : "Delete",
                      icon: Trash2,
                      danger: true,
                      run: () => setDeleting(item.id),
                    },
                  ],
                },
              ]}
            />
            {deleting === item.id && (
              <DeleteRecordButton
                module={module}
                id={item.id}
                name={item.title}
                open
                onOpenChange={(next) => !next && setDeleting(null)}
              />
            )}
          </div>
        )}
      </article>
    );
  }

  if (!permitted)
    return (
      <p role="alert" className="p-8 text-muted-foreground">
        This module is Founder-only.
      </p>
    );

  return (
    <div className="module-page mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 xl:px-8 xl:py-7">
      <header className="module-hero">
        <div className="relative z-10 min-w-0">
          <h1 className="text-3xl font-semibold sm:text-4xl">{meta.label}</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">{meta.description}</p>
        </div>
        {canCreate && <Button className="relative z-10 min-h-11 w-full sm:w-auto" aria-expanded={open} onClick={()=>{add.reset();setValidation("");setPlannedFestival(null);setDefaultAssignee("");setOpen(!open);}}><Plus className="size-4"/>{open?"Close form":actions[module]}</Button>}
      </header>
      {!(module === "attendance" && role === "founder") && <ModuleOverview module={module} data={data} fetching={query.isFetching} error={query.isError} onRefresh={()=>void query.refetch()} month={monthKey}/>}
      {data && canCreate && open && (
        <form
          id="module-create-form"
          onSubmit={submit}
          className="workspace-panel module-create space-y-5"
        >
          <div className="border-b pb-3"><h2 className="mt-1 text-xl font-semibold">{actions[module]}</h2><p className="mt-1 text-xs text-muted-foreground">Enter the information below and save to your workspace.</p></div>
          {plannedFestival && (
            <p className="text-sm text-muted-foreground">
              Planning for {plannedFestival.name}. Pick a client and adjust the post date if needed.
            </p>
          )}
          <Fields key={defaultAssignee} module={module} data={data} festival={plannedFestival} defaultAssignee={defaultAssignee} />
          {(validation || add.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {validation || message(add.error)}
            </p>
          )}
          <Button
            type="submit"
            disabled={add.isPending || (module === "calendar" && data.clients.length === 0)}
          >
            {add.isPending ? "Saving…" : "Save"}
          </Button>
        </form>
      )}
      {assignment.isError && (
        <p role="alert" className="text-sm text-destructive">
          {message(assignment.error)}
        </p>
      )}

      {module === "attendance" && role === "member" && <AttendanceNote />}
      {module === "attendance" && (
        <div className={role === "member" ? "grid items-start gap-5 xl:grid-cols-2" : "space-y-5"}>
          {role === "member" && <OfficeAttendance memberId={user.id} />}
          {role === "founder" && <FounderAttendance founderId={user.id} history={false} />}
          <OfficeNetwork userId={user.id} />
        </div>
      )}
      {change.isError && (
        <p role="alert" className="text-sm text-destructive">
          {message(change.error)}
        </p>
      )}
      {module === "attendance" && role === "member" && data && (() => {
        const today = indiaAttendanceDate(attendanceNow ?? new Date());
        const records = ((monthKey === currentAttendanceMonth ? query.data : todayAttendance.data)?.items ?? []).filter((item) => item.date === today);
        const groups = [
          { key: "present", title: "Present", items: records.filter((item) => ["present", "late", "half_day"].includes(effectiveAttendanceStatus(item, today))) },
          { key: "absent", title: "Absent", items: records.filter((item) => effectiveAttendanceStatus(item, today) === "absent") },
          { key: "leave", title: "On Leave", items: records.filter((item) => effectiveAttendanceStatus(item, today) === "leave") },
        ];
        return (
          <section className="min-w-0 space-y-3 workspace-panel">
            <h2 className="text-lg font-semibold">Today's attendance summary</h2>
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
              {groups.map((group) => (
                <details key={group.key} className="group min-w-0 rounded-lg border bg-secondary/20 open:bg-secondary/30">
                  <summary className="flex min-w-0 cursor-pointer list-none items-center justify-between gap-2 p-3 [&::-webkit-details-marker]:hidden">
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-muted-foreground">{group.title}</span>
                      <span className="block text-2xl font-bold tabular-nums">{group.items.length}</span>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground group-open:rotate-180" aria-hidden="true">⌄</span>
                  </summary>
                  <div className="max-h-64 space-y-2 overflow-y-auto border-t p-3 text-sm">
                    {group.items.length ? group.items.map((item) => (
                      <div key={item.id} className="min-w-0 rounded-md bg-card p-2">
                        <p className="break-words font-medium">{data.people.find((person) => person.id === item.assignee_id)?.name ?? "My attendance"}</p>
                        <p className="break-words text-xs text-muted-foreground">
                          {label(effectiveAttendanceStatus(item, today))}{missingAttendanceClockOut(item, today) ? " · Missing Clock Out" : ""}
                          {item.clock_in_at ? ` · In ${attendanceTime(item.clock_in_at)}` : ""}
                          {item.clock_out_at ? ` · Out ${attendanceTime(item.clock_out_at)}` : ""}
                        </p>
                      </div>
                    )) : <p className="text-muted-foreground">No recorded {group.title.toLowerCase()} entries today.</p>}
                  </div>
                </details>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Counts reflect recorded attendance only; members without records are not automatically marked absent.</p>
          </section>
        );
      })()}
      {(module === "calendar" || (module === "attendance" && role === "member")) && (
        <div className="space-y-3 workspace-panel">
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => setMonth((value) => { const next = addMonths(value, -1); if (module === "attendance") setAttendanceDate(format(next, "yyyy-MM-01")); return next; })}
              aria-label="Previous month"
            >
              <ChevronLeft />
            </Button>
            <h2 className="text-center text-lg font-semibold sm:text-xl">
              {format(month, "MMMM yyyy")}
            </h2>
            <Button
              variant="outline"
              onClick={() => setMonth((value) => { const next = addMonths(value, 1); if (module === "attendance") setAttendanceDate(format(next, "yyyy-MM-01")); return next; })}
              aria-label="Next month"
            >
              <ChevronRight />
            </Button>
          </div>
          {module === "calendar" && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={showFestivals}
                  onChange={(event) => setShowFestivals(event.target.checked)}
                  className="size-4 accent-primary"
                />
                Show festivals and key dates
              </label>
              {showFestivals && (
                <details className="max-w-lg text-xs text-muted-foreground">
                  <summary className="cursor-pointer">India · Chhattisgarh · Date sources</summary>
                  <p className="mt-2">
                    Selected dates for content planning. Movable dates are available for 2026–2027.
                    Confirm dates that depend on local observance or moon sighting before posting.
                  </p>
                  <ul className="mt-2 space-y-1">
                    {festivalSources.map(({ name, href }) => (
                      <li key={href}>
                        <a href={href} target="_blank" rel="noreferrer" className="underline">
                          {name}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>
      )}
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading…
        </p>
      )}
      {query.isError && (
        <div role="alert" className="workspace-panel">
          <p className="text-destructive">{message(query.error)}</p>
          <Button className="mt-3" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {data && module === "attendance" && role === "member" && (
        <section className="space-y-3 workspace-panel">
          <h2 className="text-lg font-semibold">Attendance calendar</h2>
          <div className="grid grid-cols-7 gap-1 text-center text-xs sm:gap-2">
            {(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const).map((day) => (
              <span key={day} className={`py-2 font-semibold ${day === "Sun" ? "text-destructive" : "text-muted-foreground"}`}>
                {day}
              </span>
            ))}
            {Array.from({ length: (month.getDay() + 6) % 7 }, (_, i) => <span key={`blank-${i}`} />)}
            {Array.from({ length: endOfMonth(month).getDate() }, (_, i) => {
              const date = `${format(month, "yyyy-MM")}-${String(i + 1).padStart(2, "0")}`;
              const records = data.items.filter((item) => item.date === date);
              const present = records.filter((item) => ["present", "late", "half_day"].includes(effectiveAttendanceStatus(item, indiaAttendanceDate(attendanceNow ?? new Date()), attendanceNow ?? new Date()))).length;
              const isSunday = new Date(month.getFullYear(), month.getMonth(), i + 1).getDay() === 0;
              return <button key={date} type="button" onClick={() => setAttendanceDate(date)}
                aria-label={`${format(new Date(month.getFullYear(), month.getMonth(), i + 1), "EEEE, d MMMM yyyy")}, ${present} present`}
                className={`min-h-14 rounded-md border px-1 py-2 hover:bg-secondary/50 ${attendanceDate === date ? "border-primary bg-primary/10" : ""} ${isSunday ? "bg-destructive/5" : ""}`}>
                <span className={`block font-semibold ${isSunday ? "text-destructive" : ""}`}>{i + 1}</span>
                <span className="block text-[10px] text-muted-foreground">{present} present</span>
              </button>;
            })}
          </div>
          <div className="rounded-lg bg-secondary/25 p-3">
            <h3 className="font-semibold">{format(new Date(`${attendanceDate}T12:00:00`), "EEEE, d MMMM yyyy")}</h3>
            {data.items.filter((item) => item.date === attendanceDate).length ?
              <div className="mt-2 space-y-2">
                {data.items.filter((item) => item.date === attendanceDate).map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm last:border-0">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 break-words">{data.people.find((person) => person.id === item.assignee_id)?.name ?? "My attendance"}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-muted-foreground">
                        {label(effectiveAttendanceStatus(item, indiaAttendanceDate(attendanceNow ?? new Date()), attendanceNow ?? new Date()))}{missingAttendanceClockOut(item, indiaAttendanceDate(attendanceNow ?? new Date()), attendanceNow ?? new Date()) ? " · Missing Clock Out" : ""}
                        {` · In: ${item.clock_in_at ? attendanceTime(item.clock_in_at) : "Not recorded"}`}
                        {` · Out: ${item.clock_out_at ? attendanceTime(item.clock_out_at) : "Not recorded"}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div> : <p className="mt-2 text-sm text-muted-foreground">No attendance records for this date.</p>}
          </div>
        </section>
      )}
      {data && module === "pipeline" && <DepartmentSalesReport founder={data.role === "founder"} />}
      {data && module === "pipeline" && (
        <section className="space-y-3 workspace-panel">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Priority clients</h2><span className="rounded-md bg-muted px-2 py-1 text-xs">{visibleItems.length} records</span></div>
          <p className="text-sm text-muted-foreground">Track important prospects, owners and follow-up dates.</p>
          <div className="module-toolbar"><div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"/><Input aria-label="Search priority clients" className="pl-9" value={clientSearch} onChange={e=>setClientSearch(e.target.value)} placeholder="Find a prospect or follow-up date…"/></div></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map(renderItem)}
            {!visibleItems.length && <p className="module-empty text-sm text-muted-foreground">No matching priority clients.</p>}
          </div>
        </section>
      )}
      {module === "calendar" && (
        <Month
          month={month}
          items={data?.items ?? []}
          festivals={showFestivals && monthKey ? festivalsForMonth(monthKey) : []}
          onPlan={data?.role === "founder" && !open ? planFestival : undefined}
          renderItem={renderItem}
        />
      )}
      {data && module === "clients" && data.role === "founder" && data.items.length > 0 && (
        <details className="workspace-panel space-y-3"><summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold">Bulk client assignment <ChevronDown className="size-4 text-muted-foreground"/></summary><p className="text-xs text-muted-foreground">Select a team member and assign several client accounts together.</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 space-y-1">
              <Label htmlFor="bulk-assign-member">Team member</Label>
              <select id="bulk-assign-member" className={chooseClass} value={bulkMember}
                onChange={(event) => setBulkMember(event.target.value)}>
                <option value="">Select member</option>
                {data.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </div>
            <Button disabled={bulkAssignment.isPending || !bulkMember || bulkClients.length === 0}
              onClick={() => bulkAssignment.mutate({ data: { member_id: bulkMember, client_ids: bulkClients } })}>
              Assign {bulkClients.length} selected client{bulkClients.length === 1 ? "" : "s"}
            </Button>
          </div>
          <div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {data.items.filter((item) => item.status !== "archived").map((item) => (
              <label key={`bulk-${item.id}`} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                <input type="checkbox" className="accent-primary" checked={bulkClients.includes(item.id)}
                  onChange={(event) => setBulkClients((prev) => event.target.checked
                    ? [...prev, item.id] : prev.filter((id) => id !== item.id))} />
                {item.title}
              </label>
            ))}
          </div>
          {bulkAssignment.isError && <p role="alert" className="text-sm text-destructive">{message(bulkAssignment.error)}</p>}
          {bulkAssignment.isSuccess && <p role="status" className="text-sm text-muted-foreground">Client assignments saved.</p>}
        </details>
      )}
      {data && ["clients","shoots","team"].includes(module) && (
        <section className="workspace-panel space-y-3">
          <div className="flex items-center justify-between gap-2"><div><h2 className="mt-1 text-xl font-semibold">{module==="clients"?"Client portfolio":module==="shoots"?"Production schedule":"Access directory"}</h2></div><span className="text-xs text-muted-foreground">{visibleItems.length} of {data.items.length} records</span></div>
          <div className="module-toolbar"><div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"/><Input aria-label={`Search ${meta.label}`} className="pl-9" type="search" value={clientSearch} onChange={e=>setClientSearch(e.target.value)} placeholder="Search name, date or information…"/></div>
            {module!=="team"&&<select className="min-h-10 rounded-md border bg-background px-3 text-sm" value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter records"><option value="">All statuses</option>{choices[module].map(value=><option key={value} value={value}>{label(value)}</option>)}</select>}
            <div className="flex gap-1 rounded-lg border bg-background p-1"><Button variant={layout==="grid"?"secondary":"ghost"} size="icon" aria-label="Grid view" aria-pressed={layout==="grid"} onClick={()=>setLayout("grid")}><LayoutGrid className="size-4"/></Button><Button variant={layout==="list"?"secondary":"ghost"} size="icon" aria-label="List view" aria-pressed={layout==="list"} onClick={()=>setLayout("list")}><List className="size-4"/></Button></div>
          </div>
        </section>
      )}
      {data && module==="tasks" && <TaskDirectory data={data} userId={user.id} onAssign={id=>{setDefaultAssignee(id);setValidation("");add.reset();setOpen(true);requestAnimationFrame(()=>document.getElementById("module-create-form")?.scrollIntoView({block:"start"}));}}/>}
      {module==="tasks" && role==="member" && <MyDailyPlanHistory/>}
      {data &&
        module !== "tasks" &&
        module !== "calendar" &&
        module !== "pipeline" &&
        module !== "attendance" &&
        (visibleItems.length ? (
          <div className={layout==="grid"?"grid gap-3 sm:grid-cols-2 2xl:grid-cols-3":"grid gap-2"}>
            {visibleItems.map(renderItem)}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed bg-card p-6 text-muted-foreground">
            {needle
              ? "No records match your search."
              : module === "clients" && role === "member"
                ? "No clients available yet."
                : role === "member"
                  ? "Nothing assigned to you yet."
                  : "No records yet. Use the button above to add the first one."}
          </p>
        ))}
    </div>
  );
}

function Fields({
  module,
  data,
  festival,
  defaultAssignee,
}: {
  module: Module;
  data: WorkspaceView;
  festival: Festival | null;
  defaultAssignee: string;
}) {
  const field = (
    name: string,
    title: string,
    type = "text",
    required = false,
    defaultValue?: string,
  ) => (
    <div className="min-w-0 space-y-1" key={name}>
      <Label htmlFor={name}>{title}</Label>
      <Input id={name} name={name} type={type} required={required} defaultValue={defaultValue} />
    </div>
  );
  const select = (
    name: string,
    title: string,
    values: Choice[],
    placeholder?: string,
    required = false,
    defaultValue?: string,
  ) => (
    <div className="min-w-0 space-y-1" key={name}>
      <Label htmlFor={name}>{title}</Label>
      <select
        className={chooseClass}
        id={name}
        name={name}
        required={required}
        defaultValue={defaultValue ?? ""}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {values.map((value) => (
          <option key={value.id} value={value.id}>
            {value.name}
          </option>
        ))}
      </select>
    </div>
  );
  const basic = (values: readonly string[]) =>
    values.map((value) => ({ id: value, name: label(value) }));
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {module === "clients" && (
        <>
          {field("business_name", "Business name", "text", true)}
          {select("category", "Category", basic(categories), undefined, true, "Other")}
          {field("contact_name", "Contact name")}
          {field("phone", "Phone", "tel")}
          {field("email", "Email", "email")}
          {field("location", "Location")}
          {field("instagram_url", "Instagram URL", "url")}
          {field("website_url", "Website URL", "url")}
          {field("joined_on", "Joining date", "date")}
          <div className="min-w-0 space-y-1 sm:col-span-2">
            <Label htmlFor="client_information">Client Notes (optional)</Label>
            <textarea
              id="client_information"
              name="client_information"
              rows={4}
              maxLength={clientInformationLimit}
              className={`${chooseClass} min-h-28 resize-y p-3`}
              placeholder="Important details, requirements, preferences or follow-up notes…"
            />
            <p className="text-xs text-muted-foreground">
              Shared with Founder and Members in Client Information.
            </p>
          </div>
          {data.role === "founder" && (
            <div className="space-y-2 sm:col-span-2">
              <Label>Assign to team members (select multiple)</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.people.map((person) => <label key={person.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <input type="checkbox" name="assignee_ids" value={person.id} className="accent-primary" />{person.name}
                </label>)}
              </div>
            </div>
          )}
        </>
      )}
      {module === "pipeline" && (
        <>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="priority-titles">Priority clients (one per line)</Label>
            <textarea id="priority-titles" name="titles" className={`${chooseClass} min-h-28 p-3`} required rows={4}
              placeholder={"ABC Resort\nXYZ Interiors\nPQR Cafe"}/>
            <p className="text-xs text-muted-foreground">Add up to 30 priority clients at once. Old priority clients remain in the list below.</p>
          </div>
          {field("contact", "Contact details")}
          {field("follow_up", "Follow-up date", "date")}
          {data.role === "founder" &&
            select("assignee_id", "Assigned to", data.people, "Unassigned")}
        </>
      )}
      {module === "team" && (
        <>
          <p className="text-sm text-muted-foreground sm:col-span-2">
            Create the account in Supabase Authentication first. Enter the same email to assign the
            Member role. This does not send an invitation or set a password.
          </p>
          {field("email", "Member email", "email", true)}
        </>
      )}
      {isSchedule(module) && (
        <>
          {field("title", "Shoot title", "text", true)}
          {field("scheduled_on", "Date", "date", true)}
          {field("starts_at", "Start time (IST)", "time")}
          {field("location", "Shoot location")}
          {select("client_id", "Client", data.clients, "No client")}
          {data.role === "founder" &&
            select("assignee_id", "Assigned to", data.people, "Unassigned")}
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="notes">Shoot requirements / notes</Label>
            <textarea
              id="notes"
              name="notes"
              maxLength={1000}
              className="min-h-20 w-full rounded-md border bg-background p-2"
            />
          </div>
        </>
      )}
      {module === "attendance" && (
        <>
          {select("member_id", "Team member", data.people, "Select a member", true)}
          {field("work_date", "Work date (IST)", "date", true)}
          {select("status", "Attendance", basic(attendanceStatuses), undefined, true, "present")}
          {field("notes", "Notes (optional)")}
        </>
      )}
      {(module === "tasks" || module === "calendar") && (
        <>
          {module === "tasks" ? (
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="titles">Tasks (one task per line)</Label>
              <textarea id="titles" name="titles" required rows={5} className={`${chooseClass} min-h-32 p-3`}
                placeholder={"Edit restaurant reel\nDesign 2 graphics\nPrepare monthly report"} />
              <p className="text-xs text-muted-foreground">Each line becomes a separate task. Maximum 30 tasks.</p>
            </div>
          ) : <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="content-titles">Content items (one per line)</Label>
            <textarea id="content-titles" name="titles" rows={5} required className={`${chooseClass} min-h-32 p-3`}
              defaultValue={festival?.name} placeholder={"Graphic: Festival poster\nReel: Product walkthrough\nStory: Behind the scenes"}/>
            <p className="text-xs text-muted-foreground">Maximum 30 items. Use "Graphic: title", "Reel: title" or "Story: title" for different types in one batch. Unprefixed lines use the type selected below.</p>
          </div>}
          {module==="tasks" && <div className="space-y-2 sm:col-span-2"><Label htmlFor="task-details">Task details / work brief (optional)</Label><textarea id="task-details" name="details" rows={5} maxLength={4000} className={`${chooseClass} min-h-32 resize-y p-3`} placeholder="Add instructions, reference links, deliverables and requirements…"/><p className="text-xs text-muted-foreground">This brief applies to each task in this batch. You can edit details separately after saving.</p></div>}
          {module === "tasks" ? (
            <div className="space-y-2 sm:col-span-2">
              <Label>Clients (select multiple)</Label>
              <p className="text-xs text-muted-foreground">
                Select one or more clients. Each task line creates a separate assignment for each selected client. Leave all unchecked for a general task.
              </p>
              <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
                {data.clients.length ? data.clients.map((client) => (
                  <label key={client.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                    <input type="checkbox" name="client_ids" value={client.id} className="accent-primary" />
                    <span className="break-words">{client.name}</span>
                  </label>
                )) : <p className="text-sm text-muted-foreground">No clients available. You can still add a general task.</p>}
              </div>
            </div>
          ) : select("client_id", "Client", data.clients, "Select a client", true)}
          {data.role === "founder" && (module === "tasks" ? (
            <div className="space-y-2 sm:col-span-2">
              <Label>Assign tasks to (select multiple)</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.people.map((person) => <label key={person.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <input type="checkbox" name="assignee_ids" value={person.id} defaultChecked={defaultAssignee===person.id} className="accent-primary" />{person.name}
                </label>)}
              </div>
            </div>
          ) : select("assignee_id", "Assigned to", data.people, "Unassigned"))}
          {module === "calendar" && !data.clients.length && (
            <p className="text-sm text-muted-foreground">
              No active clients found. Set a client status to Active before planning content.
            </p>
          )}
          {module === "tasks" ? (
            field("due_on", "Due date", "date")
          ) : (
            <>
              {field("scheduled_on", "Scheduled date", "date", true, festival?.date)}
              {select("content_kind", "Content type", basic(contentKinds), undefined, true, "graphic")}
              <div className="space-y-2 sm:col-span-2">
                <Label>Channels (select multiple)</Label>
                <div className="flex flex-wrap gap-3">{channels.map((channel)=><label key={channel} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <input name="channels" type="checkbox" value={channel} defaultChecked={channel === "instagram"} className="accent-primary"/>{label(channel)}
                </label>)}</div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Month({
  month,
  items,
  festivals,
  onPlan,
  renderItem,
}: {
  month: Date;
  items: Item[];
  festivals: Festival[];
  onPlan: ((festival: Festival) => void) | undefined;
  renderItem: (item: Item) => ReactNode;
}) {
  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [picked, setPicked] = useState("");
  const offset = (month.getDay() + 6) % 7;
  const length = endOfMonth(month).getDate();
  const today = format(new Date(), "yyyy-MM-dd");
  const monthId = format(month, "yyyy-MM");
  const days = Array.from({ length }, (_, index) => {
    const number = index + 1;
    const date = `${monthId}-${String(number).padStart(2, "0")}`;
    return {
      number,
      date,
      label: format(new Date(month.getFullYear(), month.getMonth(), number), "EEE, d MMM"),
      items: items.filter((item) => item.date === date),
      festivals: festivals.filter((festival) => festival.date === date),
    };
  });
  const agenda = days.filter((day) => day.items.length || day.festivals.length);
  // Changing month drops a day picked in another month.
  const selected =
    days.find((day) => day.date === picked) ??
    days.find((day) => day.date === today) ??
    agenda[0] ??
    days[0]!;
  const contents = (day: (typeof days)[number]) => (
    <>
      {day.festivals.map((festival) => (
        <div
          key={festival.name}
          className="min-w-0 space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs"
        >
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden="true" />
            <strong className="break-words text-primary">{festival.name}</strong>
          </div>
          {festival.region === "Chhattisgarh" && (
            <p className="text-muted-foreground">Chhattisgarh</p>
          )}
          {festival.note && <p className="break-words text-muted-foreground">{festival.note}</p>}
          {onPlan && (
            <button
              type="button"
              aria-label={`Plan content for ${festival.name}`}
              className="min-h-9 text-primary underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onPlan(festival)}
            >
              Plan post
            </button>
          )}
        </div>
      ))}
      {day.items.map(renderItem)}
    </>
  );
  return (
    <div className="@container min-w-0">
      <div className="space-y-3 @min-[59rem]:hidden">
        <div role="group" aria-label="Calendar layout" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(["calendar", "list"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={`min-h-11 rounded-md text-sm font-semibold ${view === option ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
            >
              {option === "calendar" ? "Calendar" : "List"}
            </button>
          ))}
        </div>
        {view === "calendar" ? (
          <>
            <section aria-label="Calendar month" className="overflow-hidden rounded-xl border bg-card p-2">
              <div className="grid grid-cols-7 gap-1">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((weekday) => (
                  <span key={weekday} className="py-1 text-center text-xs font-semibold text-muted-foreground">
                    {weekday}
                  </span>
                ))}
                {Array.from({ length: offset }, (_, index) => (
                  <span key={`blank-${index}`} aria-hidden />
                ))}
                {days.map((day) => {
                  const active = day.date === selected.date;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      aria-pressed={active}
                      aria-current={day.date === today ? "date" : undefined}
                      aria-label={`${day.label}, ${day.items.length} planned${day.festivals.length ? `, ${day.festivals.map((festival) => festival.name).join(", ")}` : ""}`}
                      onClick={() => setPicked(day.date)}
                      className={`flex min-h-13 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring ${active ? "border-primary bg-primary text-primary-foreground" : day.date === today ? "border-primary text-primary" : "border-transparent"}`}
                    >
                      {day.number}
                      <span className="flex h-4 items-center gap-0.5" aria-hidden="true">
                        {day.items.length > 0 && (
                          <span className={`min-w-4 rounded-full px-1 text-[11px] leading-4 ${active ? "bg-primary-foreground text-primary" : "bg-primary/15 text-primary"}`}>
                            {day.items.length}
                          </span>
                        )}
                        {day.festivals.length > 0 && <Sparkles className="size-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
            <section aria-label={`Plan for ${selected.label}`} className="rounded-xl border bg-secondary/45 p-3 sm:p-4">
              <h3 className="mb-2 text-sm font-semibold">
                {selected.label}
                {selected.date === today && <span className="ml-2 text-primary">Today</span>}
              </h3>
              {selected.items.length || selected.festivals.length ? (
                <div className="grid gap-2 sm:grid-cols-2">{contents(selected)}</div>
              ) : (
                <p className="text-sm text-muted-foreground">Nothing planned for this day.</p>
              )}
            </section>
          </>
        ) : (
      <section aria-label="Calendar agenda" className="space-y-3">
        {agenda.length ? (
          agenda.map((day) => (
            <section key={day.date} className="rounded-xl border bg-secondary/45 p-3 sm:p-4">
              <h3 className="mb-2 text-sm font-semibold">
                {day.label}
                {day.date === today && <span className="ml-2 text-primary">Today</span>}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">{contents(day)}</div>
            </section>
          ))
        ) : (
          <p className="rounded-xl border border-dashed bg-card p-5 text-sm text-muted-foreground">
            No content or key dates this month.
          </p>
        )}
      </section>
        )}
      </div>
      <section
        aria-label="Calendar month grid"
        className="hidden overflow-hidden rounded-2xl border bg-card @min-[59rem]:block"
      >
        <div className="grid grid-cols-7 gap-px bg-border">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((weekday) => (
            <div key={weekday} className="bg-secondary p-2 text-center text-xs font-semibold">
              {weekday}
            </div>
          ))}
          {Array.from({ length: offset }, (_, index) => (
            <div key={`before-${index}`} className="min-h-24 bg-muted" aria-hidden />
          ))}
          {days.map((day) => (
            <section
              key={day.date}
              aria-label={day.label}
              className="module-calendar-day min-h-28 min-w-0 space-y-2 bg-background p-2"
            >
              <span
                className={`inline-grid size-6 place-items-center rounded-full text-xs ${day.date === today ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                {day.number}
              </span>
              {contents(day)}
            </section>
          ))}
          {Array.from({ length: (7 - ((offset + length) % 7)) % 7 }, (_, index) => (
            <div key={`after-${index}`} className="min-h-24 bg-muted" aria-hidden />
          ))}
        </div>
      </section>
    </div>
  );
}
