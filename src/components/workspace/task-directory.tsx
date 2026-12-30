import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveWorkspaceTaskDetails, updateWorkspaceItem } from "@/lib/workspace-mvp.functions";
import { indiaAttendanceDate, type Item, type WorkspaceView } from "@/lib/workspace-mvp";
import { DeleteRecordButton } from "./delete-record-button";
import { RecordDates } from "./module-overview";
import { RecordMenu } from "./record-menu";

type TaskStatus = "todo" | "done";
const taskStatus = (item: Item): TaskStatus => (item.status === "done" ? "done" : "todo");

function TaskRecord({
  item,
  data,
  editing,
  setEditing,
}: {
  item: Item;
  data: WorkspaceView;
  editing: boolean;
  setEditing: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState(item.detail ?? "");
  const cache = useQueryClient();
  const save = useServerFn(saveWorkspaceTaskDetails);
  const mutation = useMutation({
    mutationFn: () => save({ data: { id: item.id, details: draft } }),
    onSuccess: async () => {
      setEditing(false);
      toast.success("Task details saved");
      await cache.invalidateQueries({ queryKey: ["workspace-mvp", data.role, "tasks"] });
    },
  });
  const client = data.clients.find((c) => c.id === item.client_id)?.name;
  const assigneeIds = item.assignee_ids?.length
    ? item.assignee_ids
    : item.assignee_id
      ? [item.assignee_id]
      : [];
  const owners = assigneeIds
    .map((id) => data.people.find((p) => p.id === id)?.name)
    .filter(Boolean);
  return (
    <article className="task-record">
      <div className="flex items-start gap-3">
        <span className="workspace-icon">
          <ClipboardList className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-semibold sm:text-base">{item.title}</h3>
          <div className="mt-1.5">
            <RecordDates posted={item.posted_at ?? null} due={item.date ?? null} />
            {data.role === "founder" && (
              <p className="mt-1 text-xs text-muted-foreground">
                Assigned to:{" "}
                {owners.join(", ") || (assigneeIds.length ? "Former member" : "Unassigned")}
              </p>
            )}
          </div>
        </div>
        <span className="max-w-32 truncate rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
          {client ?? (item.client_id ? "Client assigned" : "General task")}
        </span>
      </div>
      <div className="task-detail-box">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted-foreground">Task details</p>
        </div>
        {editing ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            <Label className="sr-only" htmlFor={`task-detail-${item.id}`}>
              Task instructions
            </Label>
            <Textarea
              id={`task-detail-${item.id}`}
              rows={5}
              maxLength={4000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Brief, requirements, reference links and deliverables…"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={mutation.isPending} type="submit">
                {mutation.isPending ? "Saving…" : "Save details"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                type="button"
                disabled={mutation.isPending}
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <span className="ml-auto text-xs text-muted-foreground">{draft.length}/4000</span>
            </div>
            {mutation.isError && (
              <p role="alert" className="text-sm text-destructive">
                {mutation.error instanceof Error
                  ? mutation.error.message
                  : "Unable to save details."}
              </p>
            )}
          </form>
        ) : (
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
            {item.detail || "No details added."}
          </p>
        )}
      </div>
    </article>
  );
}
/** Details open under the title; every change to the task is in its Edit menu. */
function TaskRow({
  item,
  data,
  deletable,
}: {
  item: Item;
  data: WorkspaceView;
  deletable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const update = useServerFn(updateWorkspaceItem);
  const cache = useQueryClient();
  const done = taskStatus(item) === "done";
  const change = useMutation({
    mutationFn: () =>
      update({ data: { module: "tasks", id: item.id, status: done ? "todo" : "done" } }),
    onSuccess: async () => {
      toast.success(done ? "Task reopened" : "Task completed");
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["workspace-mvp", data.role, "tasks"] }),
        cache.invalidateQueries({ queryKey: ["daily-member-work"] }),
      ]);
    },
  });
  const day = (value: Date) =>
    new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(value);
  return (
    <tr className="align-top hover:bg-muted/20">
      <td data-label="Posted" className="whitespace-nowrap px-3 py-3 text-muted-foreground">
        {item.posted_at ? day(new Date(item.posted_at)) : "—"}
      </td>
      <td className="max-w-80 px-3 py-3">
        <button
          type="button"
          className="member-link font-medium break-words"
          aria-expanded={open}
          aria-label={`${open ? "Hide" : "Show"} details for ${item.title}`}
          onClick={() => {
            setOpen(!open);
            setEditing(false);
          }}
        >
          {item.title}
        </button>
        {open && (
          <div className="mt-2 min-w-64">
            <TaskRecord key={String(editing)} item={item} data={data} editing={editing} setEditing={setEditing} />
          </div>
        )}
      </td>
      <td data-label="Client" className="px-3 py-3">
        {data.clients.find((c) => c.id === item.client_id)?.name ?? "General"}
      </td>
      <td data-label="Due" className="whitespace-nowrap px-3 py-3">
        {item.date ? day(new Date(`${item.date}T12:00:00+05:30`)) : "—"}
      </td>
      <td data-label="Progress" className="px-3 py-3">
        <span className={done ? "status-pill is-good" : "status-pill is-warn"}>
          {done ? "Completed" : "Pending"}
        </span>
      </td>
      <td className="px-3 py-3">
        <RecordMenu
          name={item.title}
          busy={change.isPending}
          error={change.isError && "Update failed"}
          groups={[
            {
              actions: [
                {
                  label: done ? "Reopen task" : "Mark complete",
                  icon: done ? RotateCcw : CircleCheck,
                  run: () => change.mutate(),
                },
                data.role === "founder" && {
                  label: item.detail ? "Edit details" : "Add details",
                  icon: Pencil,
                  run: () => {
                    setOpen(true);
                    setEditing(true);
                  },
                },
              ],
            },
            deletable && {
              actions: [{ label: "Delete", icon: Trash2, danger: true, run: () => setDeleting(true) }],
            },
          ]}
        />
        {deleting && (
          <DeleteRecordButton module="tasks" id={item.id} name={item.title} open onOpenChange={setDeleting} />
        )}
      </td>
    </tr>
  );
}

export function TaskDirectory({
  data,
  userId,
  onAssign,
}: {
  data: WorkspaceView;
  userId: string;
  onAssign: (id: string) => void;
}) {
  const [person, setPerson] = useState("all");
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");
  const belongs = (item: Item, id: string) =>
    item.assignee_ids?.includes(id) || (!item.assignee_ids?.length && item.assignee_id === id);
  // Members can delete a task only when it is theirs alone; shared tasks stay with the Founder.
  const canDelete = (item: Item) =>
    data.role === "founder" ||
    (item.assignee_ids?.length === 1 && item.assignee_ids[0] === userId);
  const people = data.role === "founder" ? data.people : [{ id: userId, name: "My assignments" }];
  const known = new Set(people.map((p) => p.id));
  const unassigned = (i: Item) =>
    !(i.assignee_ids?.length ? i.assignee_ids : [i.assignee_id]).some((id) => id && known.has(id));
  const groups = [
    { id: "all", name: "All assignments", count: data.items.length },
    ...people.map((p) => ({ ...p, count: data.items.filter((i) => belongs(i, p.id)).length })),
    ...(data.role === "founder"
      ? [
          {
            id: "unassigned",
            name: "Unassigned / former members",
            count: data.items.filter(unassigned).length,
          },
        ]
      : []),
  ];
  const selected = groups.find((g) => g.id === person) ?? {
    id: "all",
    name: "All assignments",
    count: data.items.length,
  };
  const needle = search.trim().toLowerCase();
  const matchingTasks = data.items
    .filter(
      (i) =>
        (selected.id === "all" ||
          (selected.id === "unassigned" ? unassigned(i) : belongs(i, selected.id))) &&
        (!date || (i.posted_at && indiaAttendanceDate(new Date(i.posted_at)) === date)) &&
        (!needle ||
          [i.title, i.detail, data.clients.find((c) => c.id === i.client_id)?.name].some((v) =>
            v?.toLowerCase().includes(needle),
          )),
    )
    .sort((a, b) => (b.posted_at ?? "").localeCompare(a.posted_at ?? ""));
  const tasks =
    statusFilter === "all"
      ? matchingTasks
      : matchingTasks.filter((item) => taskStatus(item) === statusFilter);
  return (
    <section className="task-directory">
      <aside className="workspace-panel self-start">
        <div className="mb-4 flex items-center gap-2">
          <UsersRound className="size-5 text-primary" />
          <div>
            <h2 className="text-base font-semibold">Team directory</h2>
            <p className="text-xs text-muted-foreground">Select a person to view work</p>
          </div>
        </div>
        <nav aria-label="Task assignees" className="space-y-1">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={selected.id === g.id}
              className="task-person"
              onClick={() => setPerson(g.id)}
            >
              <span className="task-avatar">
                {g.id === "all" ? (
                  <UsersRound className="size-4" />
                ) : (
                  g.name.slice(0, 2).toUpperCase()
                )}
              </span>
              <span className="min-w-0 flex-1 break-words text-left text-sm font-medium">
                {g.name}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">{g.count}</span>
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </nav>
      </aside>
      <div className="workspace-panel min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="mt-1 text-xl font-semibold">{selected.name}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-muted px-3 py-1.5 text-xs font-medium">
              {tasks.length} records
            </span>
            {data.role === "founder" && people.some((p) => p.id === selected.id) && (
              <Button size="sm" onClick={() => onAssign(selected.id)}>
                <Plus className="size-4" /> Assign task
              </Button>
            )}
          </div>
        </div>
        <div className="module-toolbar">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              aria-label="Search task details"
              placeholder="Search task, client or details…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Input
            aria-label="Filter by posting date"
            type="date"
            className="w-full sm:w-44"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {(date || search) && (
            <Button
              variant="outline"
              onClick={() => {
                setDate("");
                setSearch("");
              }}
            >
              Clear
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Filter tasks by status">
          {(
            [
              { value: "all", label: "All tasks" },
              { value: "todo", label: "To Do" },
              { value: "done", label: "Completed" },
            ] as const
          ).map((option) => (
            <Button
              key={option.value}
              type="button"
              size="sm"
              variant={statusFilter === option.value ? "default" : "outline"}
              aria-pressed={statusFilter === option.value}
              onClick={() => setStatusFilter(option.value)}
            >
              {option.label} ·{" "}
              {option.value === "all"
                ? matchingTasks.length
                : matchingTasks.filter((item) => taskStatus(item) === option.value).length}
            </Button>
          ))}
        </div>
        {tasks.length ? (
          <div className="overflow-x-auto rounded-xl border">
            <table className="task-table w-full border-collapse text-left text-sm">
              <thead className="bg-muted/60 text-xs font-semibold text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">Posted</th>
                  <th className="px-3 py-3">Work to do</th>
                  <th className="px-3 py-3">Client</th>
                  <th className="px-3 py-3">Due date</th>
                  <th className="px-3 py-3">Progress</th>
                  <th className="px-3 py-3">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tasks.map((item) => (
                  <TaskRow key={item.id} item={item} data={data} deletable={canDelete(item)} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="module-empty">
            <ClipboardList className="mx-auto size-7 text-muted-foreground" />
            <p className="mt-2 font-semibold">No matching assignments</p>
            <p className="text-sm text-muted-foreground">
              Add a task or adjust the search filters.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
