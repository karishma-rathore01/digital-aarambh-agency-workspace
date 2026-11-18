import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createWorkspaceItem,
  listWorkspace,
  updateWorkspaceItem,
} from "@/lib/workspace-mvp.functions";
import {
  categories,
  channels,
  clientStatuses,
  contentStatuses,
  createSchema,
  isShared,
  stages,
  taskStatuses,
  updateSchema,
  type Choice,
  type Item,
  type Module,
  type WorkspaceView,
} from "@/lib/workspace-mvp";
import { moduleMeta } from "./module-meta";
import { useWorkspaceRole } from "./workspace-role";

const actions = {
  clients: "Add client",
  pipeline: "Add lead",
  team: "Enable member",
  tasks: "Add task",
  calendar: "Plan content",
};
const choices = {
  clients: clientStatuses,
  pipeline: stages,
  tasks: taskStatuses,
  calendar: contentStatuses,
  team: [],
} as const;
const labels: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  in_review: "In review",
};
const label = (value: string) => labels[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
const message = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");
const chooseClass =
  "h-9 w-full rounded-md border bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring";

export function WorkspaceModule({ module }: { module: Module }) {
  const role = useWorkspaceRole();
  const permitted = role === "founder" || (role === "member" && isShared(module));
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [open, setOpen] = useState(false);
  const [validation, setValidation] = useState("");
  const client = useQueryClient();
  const list = useServerFn(listWorkspace);
  const create = useServerFn(createWorkspaceItem);
  const update = useServerFn(updateWorkspaceItem);
  const monthKey = module === "calendar" ? format(month, "yyyy-MM") : undefined;
  const query = useQuery({
    queryKey: ["workspace-mvp", role, module, monthKey],
    queryFn: () => list({ data: { module, month: monthKey } }),
    enabled: permitted,
    retry: false,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["workspace-mvp"] });
  const add = useMutation({
    mutationFn: create,
    onSuccess: async () => {
      setOpen(false);
      await refresh();
    },
  });
  const change = useMutation({ mutationFn: update, onSuccess: refresh });
  const meta = moduleMeta[module];
  const data = query.data;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation("");
    const fields = [...new FormData(event.currentTarget).entries()].filter(([, value]) =>
      String(value).trim(),
    );
    const parsed = createSchema.safeParse({ ...Object.fromEntries(fields), module });
    if (!parsed.success)
      return setValidation(parsed.error.issues[0]?.message ?? "Check the form fields.");
    add.mutate({ data: parsed.data });
  }

  function renderItem(item: Item) {
    if (!data) return null;
    const isFounder = data.role === "founder";
    const options =
      module === "calendar" && !isFounder
        ? item.status === "planned" || item.status === "in_review"
          ? ["planned", "in_review"]
          : []
        : choices[module];
    const clientName = data.clients.find((c) => c.id === item.client_id)?.name;
    const assignee = data.people.find((p) => p.id === item.assignee_id)?.name;
    return (
      <article key={item.id} className="min-w-0 rounded-xl border bg-card p-4">
        <h3 className="break-words font-semibold">{item.title}</h3>
        <p className="mt-1 break-words text-xs text-muted-foreground">
          {[
            module === "calendar" && item.detail ? label(item.detail) : item.detail,
            clientName,
            assignee,
            item.date && module !== "calendar" ? item.date : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {item.status &&
          (options.length ? (
            <select
              className={`${chooseClass} mt-3`}
              aria-label={`Status for ${item.title}`}
              value={item.status}
              disabled={change.isPending}
              onChange={(event) => {
                const parsed = updateSchema.safeParse({
                  module,
                  id: item.id,
                  status: event.target.value,
                });
                if (parsed.success) change.mutate({ data: parsed.data });
              }}
            >
              {options.map((value) => (
                <option key={value} value={value}>
                  {label(value)}
                </option>
              ))}
            </select>
          ) : (
            <span className="mt-2 inline-block rounded-full bg-secondary px-2 py-1 text-xs">
              {label(item.status)}
            </span>
          ))}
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
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border bg-gradient-warm p-6 md:p-8">
        <div>
          <p className="eyebrow text-primary">
            {role === "founder" ? "Founder workspace" : "My assigned work"}
          </p>
          <h1 className="mt-2 text-4xl font-semibold">{meta.label}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{meta.description}</p>
        </div>
        {data?.role === "founder" && (
          <Button
            onClick={() => {
              add.reset();
              setValidation("");
              setOpen(!open);
            }}
            aria-expanded={open}
          >
            <Plus className="size-4" />
            {open ? "Close form" : actions[module]}
          </Button>
        )}
      </header>
      {data?.role === "founder" && open && (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-5 shadow-card">
          <h2 className="text-xl font-semibold">{actions[module]}</h2>
          <Fields module={module} data={data} />
          {(validation || add.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {validation || message(add.error)}
            </p>
          )}
          <Button type="submit" disabled={add.isPending}>
            {add.isPending ? "Saving…" : "Save"}
          </Button>
        </form>
      )}
      {change.isError && (
        <p role="alert" className="text-sm text-destructive">
          {message(change.error)}
        </p>
      )}
      {module === "calendar" && (
        <div className="flex items-center justify-between rounded-xl border bg-card p-3">
          <Button
            variant="outline"
            onClick={() => setMonth((value) => addMonths(value, -1))}
            aria-label="Previous month"
          >
            <ChevronLeft />
          </Button>
          <h2 className="text-xl font-semibold">{format(month, "MMMM yyyy")}</h2>
          <Button
            variant="outline"
            onClick={() => setMonth((value) => addMonths(value, 1))}
            aria-label="Next month"
          >
            <ChevronRight />
          </Button>
        </div>
      )}
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading…
        </p>
      )}
      {query.isError && (
        <div role="alert" className="rounded-xl border bg-card p-4">
          <p className="text-destructive">{message(query.error)}</p>
          <Button className="mt-3" variant="outline" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {data && module === "pipeline" && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {stages.map((stage) => {
            const records = data.items.filter((item) => item.status === stage);
            return (
              <section key={stage} className="space-y-3 rounded-xl border bg-secondary/50 p-3">
                <h2 className="text-sm font-semibold">
                  {label(stage)} <span className="text-muted-foreground">· {records.length}</span>
                </h2>
                {records.map(renderItem)}
                {!records.length && <p className="text-xs text-muted-foreground">No leads</p>}
              </section>
            );
          })}
        </div>
      )}
      {data && module === "calendar" && (
        <Month month={month} items={data.items} renderItem={renderItem} />
      )}
      {data &&
        module !== "calendar" &&
        module !== "pipeline" &&
        (data.items.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map(renderItem)}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed bg-card p-6 text-muted-foreground">
            {role === "member"
              ? "Nothing assigned to you yet."
              : "No records yet. Use the button above to add the first one."}
          </p>
        ))}
    </div>
  );
}

function Fields({ module, data }: { module: Module; data: WorkspaceView }) {
  const field = (name: string, title: string, type = "text", required = false) => (
    <div className="space-y-1" key={name}>
      <Label htmlFor={name}>{title}</Label>
      <Input id={name} name={name} type={type} required={required} />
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
    <div className="space-y-1" key={name}>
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
        </>
      )}
      {module === "pipeline" && (
        <>
          {field("title", "Lead or business name", "text", true)}
          {field("contact", "Contact details")}
          {field("follow_up", "Follow-up date", "date")}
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
      {(module === "tasks" || module === "calendar") && (
        <>
          {field("title", module === "tasks" ? "Task title" : "Content title", "text", true)}
          {select(
            "client_id",
            "Client",
            data.clients,
            module === "calendar" ? "Select a client" : "No client",
            module === "calendar",
          )}
          {select("assignee_id", "Assigned to", data.people, "Unassigned")}
          {module === "tasks" ? (
            field("due_on", "Due date", "date")
          ) : (
            <>
              {field("scheduled_on", "Scheduled date", "date", true)}
              {select("channel", "Channel", basic(channels), undefined, true, "instagram")}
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
  renderItem,
}: {
  month: Date;
  items: Item[];
  renderItem: (item: Item) => ReactNode;
}) {
  const offset = (month.getDay() + 6) % 7;
  const length = endOfMonth(month).getDate();
  const today = format(new Date(), "yyyy-MM-dd");
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <div className="grid min-w-[58rem] grid-cols-7 gap-px bg-border">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((weekday) => (
          <div key={weekday} className="bg-secondary p-2 text-center text-xs font-semibold">
            {weekday}
          </div>
        ))}
        {Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, index) => {
          const day = index - offset + 1;
          if (day < 1 || day > length)
            return <div key={index} className="min-h-24 bg-muted" aria-hidden />;
          const date = `${format(month, "yyyy-MM")}-${String(day).padStart(2, "0")}`;
          return (
            <section key={index} aria-label={date} className="min-h-24 space-y-2 bg-background p-2">
              <span
                className={`inline-grid size-6 place-items-center rounded-full text-xs ${date === today ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                {day}
              </span>
              {items.filter((item) => item.date === date).map(renderItem)}
            </section>
          );
        })}
      </div>
    </div>
  );
}
