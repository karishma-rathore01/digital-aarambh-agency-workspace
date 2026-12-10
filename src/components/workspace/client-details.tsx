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
import { Label } from "@/components/ui/label";
import {
  getWorkspaceClient,
  updateWorkspaceClientInformation,
  updateWorkspaceClientNotes,
} from "@/lib/workspace-mvp.functions";
import { clientInformationLimit, clientNotesLimit } from "@/lib/workspace-mvp";

export function ClientDetails({
  id,
  title,
  founder,
}: {
  id: string;
  title: string;
  founder: boolean;
}) {
  const [open, setOpen] = useState(false);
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
        <Button
          className="mt-3 min-h-11 w-full justify-start sm:w-auto"
          variant="outline"
          aria-label={`Open ${title} details and notes`}
        >
          <FileText aria-hidden="true" />
          Details &amp; notes
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader className="rounded-xl border bg-gradient-warm p-4"><p className="eyebrow text-primary">Client workspace</p>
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
            <section className="space-y-2" aria-label="Client progress">
              <h3 className="font-semibold">Client progress</h3>
              <dl className="grid grid-cols-2 gap-2 sm:gap-3">
                <div className="min-w-0 rounded-xl border bg-secondary/50 p-3">
                  <dt className="text-xs sm:text-sm">Graphics completed</dt>
                  <dd className="mt-1 text-xl font-semibold sm:text-2xl">
                    {data.graphicsCompleted} / {data.graphicsTotal}
                  </dd>
                </div>
                <div className="min-w-0 rounded-xl border bg-secondary/50 p-3">
                  <dt className="text-xs sm:text-sm">Shoots completed</dt>
                  <dd className="mt-1 text-xl font-semibold sm:text-2xl">
                    {data.shootsCompleted} / {data.shootsTotal}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Tagged graphics count as complete when approved or published. Cancelled shoots are
                excluded.
              </p>
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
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
