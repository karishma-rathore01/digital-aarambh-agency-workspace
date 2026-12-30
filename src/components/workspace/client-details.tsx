import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileText, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getWorkspaceClient,
  updateWorkspaceClientCounts,
  updateWorkspaceClientInformation,
  updateWorkspaceClientNotes,
} from "@/lib/workspace-mvp.functions";
import {
  clientCountKinds,
  clientCountLimit,
  clientInformationLimit,
  clientNotesLimit,
  type ClientCountKind,
} from "@/lib/workspace-mvp";

export function ClientDetails({
  id,
  title,
  founder,
  open: controlled,
  onOpenChange,
}: {
  id: string;
  title: string;
  founder: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = onOpenChange ?? setOwn;
  const list = useServerFn(getWorkspaceClient);
  const client = useQueryClient();
  const key = ["workspace-mvp", "client-details", id, founder];
  const query = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { id } }),
    enabled: open,
    retry: false,
  });
  const data = query.data;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="member-link" aria-label={`Open ${title} details and notes`}>
          {title}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader className="rounded-xl border bg-gradient-warm p-4">
          <DialogTitle className="break-words text-2xl">{title}</DialogTitle>
          <DialogDescription>
            {data
              ? [data.client.category, data.client.location, data.client.status]
                  .filter(Boolean)
                  .join(" · ")
              : "Progress and working notes for this client."}
          </DialogDescription>
        </DialogHeader>
        {query.isPending && (
          <p role="status" className="text-sm">
            Loading client details…
          </p>
        )}
        {query.isError && (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>Could not load this client’s details.</p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {data && open && (
          <>
            <section className="space-y-2" aria-label="Client progress">
              <div className="grid gap-3 sm:grid-cols-2">
                {clientCountKinds.map((kind) => (
                  <ClientCount
                    key={kind}
                    id={id}
                    kind={kind}
                    counts={data[kind]}
                    onSaved={(counts) => client.setQueryData(key, { ...data, [kind]: counts })}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Counts go up automatically: graphics when approved or published, shoots when
                completed. Edit a count to include work that was not recorded here.
              </p>
            </section>
            <ClientInformation
              id={id}
              information={data.client.workspace_information ?? ""}
              onSaved={(information) =>
                client.setQueryData(key, {
                  ...data,
                  client: { ...data.client, workspace_information: information },
                })
              }
            />
            <ClientNotes
              id={id}
              founder={founder}
              notes={data.client.workspace_notes ?? ""}
              onSaved={(notes) =>
                client.setQueryData(key, {
                  ...data,
                  client: { ...data.client, workspace_notes: notes },
                })
              }
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

type Counts = { completed: number; total: number; edited: boolean };

function ClientCount({
  id,
  kind,
  counts,
  onSaved,
}: {
  id: string;
  kind: ClientCountKind;
  counts: Counts;
  onSaved: (counts: Counts) => void;
}) {
  const name = kind === "graphics" ? "Graphics" : "Shoots";
  const [editing, setEditing] = useState(false);
  const [completed, setCompleted] = useState("");
  const [total, setTotal] = useState("");
  const persist = useServerFn(updateWorkspaceClientCounts);
  const mutation = useMutation({
    mutationFn: (next: { completed: number; total: number } | null) =>
      persist({ data: { id, kind, counts: next } }),
    onSuccess: (saved) => {
      onSaved(saved);
      setEditing(false);
    },
  });
  const tooMany = completed !== "" && total !== "" && Number(completed) > Number(total);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tooMany) mutation.mutate({ completed: Number(completed), total: Number(total) });
  }
  const field = (label: string, value: string, change: (value: string) => void) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={`${kind}-${label}-${id}`}>{label}</Label>
      <Input
        id={`${kind}-${label}-${id}`}
        aria-label={`${name} ${label.toLowerCase()}`}
        type="number"
        inputMode="numeric"
        min={0}
        max={clientCountLimit}
        step={1}
        required
        value={value}
        disabled={mutation.isPending}
        onChange={(event) => change(event.target.value)}
      />
    </div>
  );
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{name} completed</h3>
        {!editing && (
          <Button
            variant="outline"
            size="sm"
            className="min-h-11"
            aria-label={`Edit ${kind} count`}
            onClick={() => {
              setCompleted(String(counts.completed));
              setTotal(String(counts.total));
              mutation.reset();
              setEditing(true);
            }}
          >
            <Pencil aria-hidden="true" /> Edit
          </Button>
        )}
      </div>
      {editing ? (
        <form className="mt-2 space-y-3" onSubmit={submit}>
          <div className="grid grid-cols-2 gap-3">
            {field("Completed", completed, setCompleted)}
            {field("Total", total, setTotal)}
          </div>
          {tooMany && (
            <p role="alert" className="text-sm text-destructive">
              Completed cannot be more than the total.
            </p>
          )}
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {mutation.error instanceof Error ? mutation.error.message : "Could not save. Try again."}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="min-h-11" disabled={mutation.isPending || tooMany}>
              {mutation.isPending ? "Saving…" : "Save count"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={mutation.isPending}
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
          {counts.edited && (
            <Button
              type="button"
              variant="link"
              className="h-auto p-0"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(null)}
            >
              Go back to the automatic count
            </Button>
          )}
        </form>
      ) : (
        <p className="metric-number">
          {counts.completed} / {counts.total}
        </p>
      )}
    </div>
  );
}

function ClientInformation({
  id,
  information,
  onSaved,
}: {
  id: string;
  information: string;
  onSaved: (information: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const persist = useServerFn(updateWorkspaceClientInformation);
  const mutation = useMutation({
    mutationFn: (value: string) => persist({ data: { id, information: value } }),
    onSuccess: (_result, value) => {
      onSaved(value);
      setEditing(false);
      setSaved(true);
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() !== information) mutation.mutate(draft.trim());
    else setEditing(false);
  }
  return (
    <section aria-label="Client information" className="min-w-0 space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <FileText className="size-4 text-primary" aria-hidden="true" /> Client information
        </h3>
        {!editing && (
          <Button variant="outline" size="sm" className="min-h-11" onClick={() => {
            setDraft(information);
            setSaved(false);
            mutation.reset();
            setEditing(true);
          }}>
            {information ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {information ? "Edit information" : "Add information"}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Shared client details. Founders and members can add or edit this information.</p>
      {editing ? (
        <form className="space-y-3" onSubmit={submit}>
          <Label htmlFor={`client-info-${id}`}>Client information</Label>
          <textarea
            id={`client-info-${id}`}
            rows={5}
            maxLength={clientInformationLimit}
            className="min-h-28 w-full rounded-md border bg-background p-3 text-base focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            placeholder="Business description, brand preferences, requirements and instructions…"
            value={draft}
            disabled={mutation.isPending}
            onChange={(event) => setDraft(event.target.value)}
          />
          <p className="text-right text-xs text-muted-foreground">{draft.length} / {clientInformationLimit}</p>
          {mutation.isError && <p role="alert" className="text-sm text-destructive">Could not save information. Your draft is still here.</p>}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button type="submit" className="min-h-11" disabled={mutation.isPending || draft.trim() === information}>
              {mutation.isPending ? "Saving…" : "Save information"}
            </Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={mutation.isPending} onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {information || "No client information added yet."}
        </p>
      )}
      {saved && <p role="status" className="text-sm font-medium">Information saved.</p>}
    </section>
  );
}

function ClientNotes({
  id,
  founder,
  notes,
  onSaved,
}: {
  id: string;
  founder: boolean;
  notes: string;
  onSaved: (notes: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const persist = useServerFn(updateWorkspaceClientNotes);
  const mutation = useMutation({
    mutationFn: (value: string) => persist({ data: { id, notes: value } }),
    onSuccess: (_result, value) => {
      onSaved(value);
      setEditing(false);
      setSaved(true);
    },
  });
  function startEdit() {
    setDraft(notes);
    setSaved(false);
    mutation.reset();
    setEditing(true);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() !== notes) mutation.mutate(draft.trim());
  }
  return (
    <section
      aria-label="Client notes"
      className="min-w-0 space-y-3 rounded-xl border bg-card p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <FileText className="size-4 text-primary" aria-hidden="true" /> Client notes
        </h3>
        {founder && !editing && (
          <Button variant="outline" size="sm" className="min-h-11" onClick={startEdit}>
            {notes ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {notes ? "Edit notes" : "Add notes"}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Visible to workspace members who can open this client. Only the Founder can make changes.
      </p>
      {editing ? (
        <form className="space-y-3" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor={`client-notes-${id}`}>Extra client information</Label>
            <textarea
              id={`client-notes-${id}`}
              rows={5}
              maxLength={clientNotesLimit}
              className="min-h-28 w-full rounded-md border bg-background p-3 text-base focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
              placeholder="Add preferences, approval instructions or follow-up details."
              value={draft}
              disabled={mutation.isPending}
              onChange={(event) => setDraft(event.target.value)}
            />
            <p className="text-right text-xs text-muted-foreground">
              {draft.length} / {clientNotesLimit}
            </p>
          </div>
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              Could not save notes. Your draft is still here. Try again.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              type="submit"
              className="min-h-11"
              disabled={mutation.isPending || draft.trim() === notes}
            >
              {mutation.isPending ? "Saving…" : "Save notes"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={mutation.isPending}
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {notes || "No notes yet."}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm font-medium">
          Notes saved.
        </p>
      )}
    </section>
  );
}
