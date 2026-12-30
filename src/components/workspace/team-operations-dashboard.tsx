import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CircleCheck, Pin, PinOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listWorkspaceUrgent,
  pinWorkspaceUrgent,
  publishWorkspaceUrgent,
  resolveWorkspaceUrgent,
} from "@/lib/workspace-mvp.functions";
import { urgentCreateSchema } from "@/lib/workspace-mvp";
import { useWorkspaceRole } from "./workspace-role";
import { DeleteRecordButton } from "./delete-record-button";
import { RecordMenu } from "./record-menu";

export function UrgentWork() {
  const role = useWorkspaceRole();
  const client = useQueryClient();
  const list = useServerFn(listWorkspaceUrgent);
  const publish = useServerFn(publishWorkspaceUrgent);
  const resolve = useServerFn(resolveWorkspaceUrgent);
  const pin = useServerFn(pinWorkspaceUrgent);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [validation, setValidation] = useState("");
  const key = ["workspace-mvp", "urgent", role];
  const query = useQuery({
    queryKey: key,
    queryFn: () => list(),
    enabled: role !== null,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const add = useMutation({
    mutationFn: publish,
    onSuccess: async () => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: key });
    },
  });
  const togglePin = useMutation({ mutationFn: pin, onSuccess: () => client.invalidateQueries({ queryKey: key }) });
  const close = useMutation({
    mutationFn: resolve,
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setValidation("");
    const parsed = urgentCreateSchema.safeParse({
      title: data.get("title"),
      due_on: data.get("due_on") || undefined,
    });
    if (!parsed.success) {
      setValidation(parsed.error.issues[0]?.message ?? "Check the fields.");
      return;
    }
    add.mutate({ data: parsed.data });
  }
  return (
    <section
      className="space-y-4 rounded-2xl border border-primary/25 bg-primary/5 p-5 md:p-6"
      aria-label="Urgent work"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-primary">
          <AlertTriangle className="size-5" />
          Urgent work
        </h2>
        {role === "founder" && (
          <Button
            variant="outline"
            onClick={() => {
              setOpen(!open);
              setValidation("");
              add.reset();
            }}
          >
            {open ? "Cancel" : "Post for everyone"}
          </Button>
        )}
      </div>
      {role === "founder" && open && (
        <form
          onSubmit={submit}
          className="grid gap-3 workspace-panel sm:grid-cols-[1fr_auto_auto] sm:items-end"
        >
          <p className="text-sm text-muted-foreground sm:col-span-3">
            Everyone in the workspace will see this notice. Use a team-safe title.
          </p>
          <div className="space-y-1">
            <Label htmlFor="urgent-title">Urgent work title</Label>
            <Input id="urgent-title" name="title" maxLength={160} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="urgent-due">Due date</Label>
            <Input id="urgent-due" name="due_on" type="date" />
          </div>
          <Button type="submit" disabled={add.isPending}>
            Post urgent work
          </Button>
          {validation && (
            <p role="alert" className="text-sm text-destructive sm:col-span-3">
              {validation}
            </p>
          )}
        </form>
      )}
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading urgent work…
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          Unable to load urgent work.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {(add.isError || close.isError || togglePin.isError) && (
        <p role="alert" className="text-sm text-destructive">
          Unable to update urgent work.
        </p>
      )}
      {query.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">No active urgent work for the team.</p>
      )}
      {query.data?.map((notice) => (
        <div
          key={notice.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3"
        >
          <div>
            <p className="flex items-center gap-2 font-semibold">{notice.is_pinned && <Pin className="size-4 text-primary" />} {notice.title}</p>
            {notice.due_on && <p className="text-xs text-muted-foreground">Due {notice.due_on}</p>}
          </div>
          {role === "founder" && (
            <RecordMenu
              name={notice.title}
              busy={togglePin.isPending || close.isPending}
              groups={[
                {
                  actions: [
                    {
                      label: notice.is_pinned ? "Unpin" : "Pin to top",
                      icon: notice.is_pinned ? PinOff : Pin,
                      run: () => togglePin.mutate({ data: { id: notice.id, pinned: !notice.is_pinned } }),
                    },
                    {
                      label: "Mark resolved",
                      icon: CircleCheck,
                      run: () => close.mutate({ data: { id: notice.id } }),
                    },
                  ],
                },
                {
                  actions: [
                    { label: "Delete", icon: Trash2, danger: true, run: () => setDeleting(notice.id) },
                  ],
                },
              ]}
            />
          )}
          {deleting === notice.id && (
            <DeleteRecordButton
              module="urgent"
              id={notice.id}
              name={notice.title}
              open
              onOpenChange={(next) => !next && setDeleting(null)}
            />
          )}
        </div>
      ))}
    </section>
  );
}
