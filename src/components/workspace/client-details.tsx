import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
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
import { getWorkspaceClient, updateWorkspaceClientNotes } from "@/lib/workspace-mvp.functions";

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
  const save = useServerFn(updateWorkspaceClientNotes);
  const client = useQueryClient();
  const key = ["workspace-mvp", "client-details", id, founder];
  const query = useQuery({
    queryKey: key,
    queryFn: () => list({ data: { id } }),
    enabled: open,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({
      data: { id, notes: String(new FormData(event.currentTarget).get("notes") ?? "") },
    });
  }
  const data = query.data;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="mt-3" size="sm" variant="outline" aria-label={`Open ${title} details`}>
          View client
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {data
              ? [data.client.category, data.client.location, data.client.status]
                  .filter(Boolean)
                  .join(" · ")
              : "Graphics, shoots and shared client notes."}
          </DialogDescription>
        </DialogHeader>
        {query.isPending && <p role="status">Loading client progress…</p>}
        {query.isError && <p role="alert">Could not load this client’s progress.</p>}
        {data && (
          <>
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border bg-secondary/50 p-3">
                <dt className="text-sm">Graphics completed</dt>
                <dd className="text-2xl font-semibold">
                  {data.graphicsCompleted} / {data.graphicsTotal}
                </dd>
              </div>
              <div className="rounded-xl border bg-secondary/50 p-3">
                <dt className="text-sm">Shoots completed</dt>
                <dd className="text-2xl font-semibold">
                  {data.shootsCompleted} / {data.shootsTotal}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">
              Tagged graphics count as complete when approved or published. Cancelled shoots are
              excluded.
            </p>
            {founder ? (
              <form className="space-y-2" onSubmit={submit}>
                <Label htmlFor={`client-notes-${id}`}>Shared client notes</Label>
                <p className="text-xs text-muted-foreground">Visible to all workspace members.</p>
                <textarea
                  id={`client-notes-${id}`}
                  name="notes"
                  rows={4}
                  maxLength={2000}
                  className="w-full rounded-md border bg-background p-2 text-sm"
                  defaultValue={data.client.workspace_notes ?? ""}
                  onChange={() => mutation.reset()}
                />
                <Button type="submit" disabled={mutation.isPending}>
                  Save notes
                </Button>
                {mutation.isSuccess && (
                  <p role="status" className="text-sm">
                    Notes saved.
                  </p>
                )}
                {mutation.isError && (
                  <p role="alert" className="text-sm text-destructive">
                    Could not save notes.
                  </p>
                )}
              </form>
            ) : (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Shared client notes</h3>
                <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                  {data.client.workspace_notes || "No notes yet."}
                </p>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
