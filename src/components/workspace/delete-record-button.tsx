import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { removeWorkspaceRecord } from "@/lib/workspace-mvp.functions";
import type { DeleteWorkspaceRecord } from "@/lib/workspace-mvp";

export function DeleteRecordButton({
  module,
  id,
  name,
  date,
  compact = false,
  open: controlled,
  onOpenChange,
}: DeleteWorkspaceRecord & {
  name: string;
  date?: string | null | undefined;
  compact?: boolean;
  /** Pass both to open the confirmation from an Edit menu instead of its own button. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = onOpenChange ?? setOwn;
  const remove = useServerFn(removeWorkspaceRecord);
  const client = useQueryClient();
  const kind = {
    clients: "client", pipeline: "lead", tasks: "task", calendar: "content item",
    shoots: "shoot", attendance: "attendance record", team: "team member access",
    urgent: "urgent notice",
  }[module];
  const teamAccess = module === "team";
  const shortAction = module === "attendance" ? "Delete attendance"
    : module === "pipeline" ? "Delete lead"
    : teamAccess ? "Remove access" : "Delete";
  const mutation = useMutation({
    mutationFn: () => remove({ data: { module, id } }),
    onSuccess: () => {
      setOpen(false);
      toast.success(teamAccess ? "Workspace access removed" : `${kind} deleted`);
      void client.invalidateQueries({ queryKey: ["workspace-mvp", "founder", module] });
      if (module === "attendance") {
        void client.invalidateQueries({ queryKey: ["workspace-mvp", "founder", "attendance-today"] });
        void client.invalidateQueries({ queryKey: ["office-attendance"] });
      }
      if (module === "urgent") {
        void client.invalidateQueries({ queryKey: ["workspace-mvp", "urgent"] });
      }
      if (module === "tasks") void client.invalidateQueries({ queryKey: ["daily-member-work"] });
      // Other views can show references to the deleted client, task, or member.
      void client.invalidateQueries({ queryKey: ["workspace-mvp"] });
    },
  });
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        if (next) mutation.reset();
        setOpen(next);
      }}
    >
      {controlled === undefined && (
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={compact ? "h-9 w-9 shrink-0 p-0 text-destructive" : "min-h-11 text-destructive"}
          aria-label={module === "attendance" ? `Delete attendance for ${name}` : `${teamAccess ? "Remove access for" : "Delete"} ${name}`}
        >
          <Trash2 aria-hidden="true" className="h-4 w-4" />
          {!compact && shortAction}
        </Button>
      </AlertDialogTrigger>
      )}
      <AlertDialogContent className="max-h-[calc(100dvh_-_1rem)] w-[calc(100%_-_1rem)] overflow-y-auto rounded-xl p-4 sm:p-6">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {teamAccess ? "Remove workspace access?" : `Delete this ${kind}?`}
          </AlertDialogTitle>
          <AlertDialogDescription className="[overflow-wrap:anywhere]">
            {teamAccess ? (
              <>Remove workspace access for <strong>{name}</strong>? Their login account and historical records will be kept.</>
            ) : (
              <>Permanently delete {kind} <strong>{name}</strong>{date && <> on <strong>{date}</strong></>}?
                {module === "clients" && " Clients with calendar entries must have those entries removed first. You can archive a client instead."}
                {module === "attendance" && " This won't delete the team member's account."}
                {module === "urgent" && " This is different from resolving the notice."}
                {" "}This action cannot be undone.</>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {mutation.error instanceof Error
              ? mutation.error.message
              : "Could not delete the record."}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending} className="min-h-11">
            Cancel
          </AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Working…" : teamAccess ? "Remove access" : module === "attendance" ? "Delete attendance" : module === "pipeline" ? "Delete lead" : "Delete permanently"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
