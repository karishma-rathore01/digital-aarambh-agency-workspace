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
}: DeleteWorkspaceRecord & { name: string; date?: string | null | undefined }) {
  const [open, setOpen] = useState(false);
  const remove = useServerFn(removeWorkspaceRecord);
  const client = useQueryClient();
  const lead = module === "pipeline";
  const mutation = useMutation({
    mutationFn: () => remove({ data: { module, id } }),
    onSuccess: () => {
      setOpen(false);
      toast.success(lead ? "Lead deleted" : "Attendance record deleted");
      void client.invalidateQueries({ queryKey: ["workspace-mvp", "founder", module] });
      if (!lead) {
        void client.invalidateQueries({
          queryKey: ["workspace-mvp", "founder", "attendance-today"],
        });
      }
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
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 text-destructive"
          aria-label={`Delete ${lead ? "lead" : "attendance for"} ${name}`}
        >
          <Trash2 aria-hidden="true" />
          {lead ? "Delete lead" : "Delete attendance"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100dvh_-_1rem)] w-[calc(100%_-_1rem)] overflow-y-auto rounded-xl p-4 sm:p-6">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {lead ? "Delete this lead?" : "Delete this attendance record?"}
          </AlertDialogTitle>
          <AlertDialogDescription className="[overflow-wrap:anywhere]">
            {lead ? (
              <>
                This will permanently delete the lead <strong>{name}</strong> from the Sales
                Pipeline.
              </>
            ) : (
              <>
                This will permanently delete the attendance record for <strong>{name}</strong>
                {date && (
                  <>
                    {" "}
                    on <strong>{date}</strong>
                  </>
                )}
                . It won’t delete the team member’s account.
              </>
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
            {mutation.isPending ? "Deleting…" : lead ? "Delete lead" : "Delete attendance"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
