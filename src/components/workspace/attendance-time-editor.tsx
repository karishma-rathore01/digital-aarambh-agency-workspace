import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { correctWorkspaceAttendanceTimes } from "@/lib/workspace-mvp.functions";
import { attendanceInputTime, type Item } from "@/lib/workspace-mvp";

export function AttendanceTimeEditor({ item, name }: { item: Item; name: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const save = useServerFn(correctWorkspaceAttendanceTimes);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      setOpen(false);
      await client.invalidateQueries({
        queryKey: ["workspace-mvp", "founder"],
      });
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const values = new FormData(event.currentTarget);
    const clockIn = String(values.get("clockIn") || "");
    const clockOut = String(values.get("clockOut") || "");
    if (!clockIn && !clockOut) {
      setError("Enter at least one time.");
      return;
    }
    mutation.mutate({
      data: { id: item.id, clockIn: clockIn || undefined, clockOut: clockOut || undefined },
    });
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        if (next) {
          setError("");
          mutation.reset();
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" aria-label={`Edit times for ${name}`}>
          Edit times
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit attendance times</DialogTitle>
          <DialogDescription>
            {name} · {item.date} · India Standard Time
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor={`clock-in-${item.id}`}>Clock-in (IST)</Label>
            <Input
              id={`clock-in-${item.id}`}
              name="clockIn"
              type="time"
              step="1"
              defaultValue={attendanceInputTime(item.clock_in_at)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`clock-out-${item.id}`}>Clock-out (IST)</Label>
            <Input
              id={`clock-out-${item.id}`}
              name="clockOut"
              type="time"
              step="1"
              defaultValue={attendanceInputTime(item.clock_out_at)}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Leave a field blank to keep its current value.
          </p>
          {(error || mutation.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {error ||
                (mutation.error instanceof Error
                  ? mutation.error.message
                  : "Could not save times.")}
            </p>
          )}
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Save times"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
