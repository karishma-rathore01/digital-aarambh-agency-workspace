import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  cancelMyWorkspaceLeave,
  getWorkspaceLeaveRequests,
  requestWorkspaceLeave,
} from "@/lib/workspace-mvp.functions";
import { indiaAttendanceDate, leaveRequestSchema } from "@/lib/workspace-mvp";

const kinds = ["Sick leave", "Personal work", "Family function", "Emergency", "Other"];
const dayFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const day = (value: string) => dayFormat.format(new Date(`${value}T00:00:00Z`));
export const leaveDates = (leave: { start_date: string; end_date: string }) =>
  leave.start_date === leave.end_date
    ? day(leave.start_date)
    : `${day(leave.start_date)} to ${day(leave.end_date)}`;
const text = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");

/** Shared with the leave application list, so both always agree. */
export function useMyLeaves() {
  const list = useServerFn(getWorkspaceLeaveRequests);
  return useQuery({
    queryKey: ["workspace-leaves", false],
    queryFn: () => list(),
    refetchInterval: 45_000,
    retry: false,
  });
}

/** Works from any internet connection: leave never needs the office Wi-Fi. */
export function TakeLeave({ clockedIn }: { clockedIn: boolean }) {
  const today = indiaAttendanceDate();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [kind, setKind] = useState(kinds[0]!);
  const [note, setNote] = useState("");
  const [invalid, setInvalid] = useState("");
  const client = useQueryClient();
  const request = useServerFn(requestWorkspaceLeave);
  const withdraw = useServerFn(cancelMyWorkspaceLeave);
  const leaves = useMyLeaves();
  const refresh = () => client.invalidateQueries({ queryKey: ["workspace-leaves"] });
  const add = useMutation({
    mutationFn: request,
    onSuccess: async () => {
      setOpen(false);
      toast.success("Leave sent to the Founder");
      await refresh();
    },
  });
  const cancel = useMutation({
    mutationFn: withdraw,
    onSuccess: () => toast.success("Leave cancelled"),
    onSettled: refresh,
  });
  const upcoming = (leaves.data ?? [])
    .filter((leave) => leave.end_date >= today && leave.status !== "rejected")
    .sort((a, b) => a.start_date.localeCompare(b.start_date));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const detail = note.trim();
    if (kind === "Other" && !detail) return setInvalid("Add a short reason.");
    const parsed = leaveRequestSchema.safeParse({
      start_date: from,
      end_date: to,
      reason: detail ? `${kind}: ${detail}` : kind,
    });
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message ?? "Check the dates.");
    setInvalid("");
    add.mutate({ data: parsed.data });
  }

  return (
    <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Not working? You can add leave from anywhere, without the office Wi-Fi.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => {
            // Someone who has already clocked in today can only plan a later day.
            const start = clockedIn
              ? new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
              : today;
            setFrom(start);
            setTo(start);
            setNote("");
            setInvalid("");
            add.reset();
            setOpen(true);
          }}
        >
          <CalendarOff aria-hidden="true" /> Take leave
        </Button>
      </div>
      {upcoming.map((leave) => (
        <div
          key={leave.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3 text-sm"
        >
          <span className="min-w-0 break-words">
            <strong>{leaveDates(leave)}</strong>, {leave.reason}
            <span className="block text-xs text-muted-foreground">
              {leave.status === "approved" ? "Approved" : "Waiting for the Founder's approval"}
            </span>
          </span>
          {leave.status === "pending" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate({ data: { id: leave.id } })}
            >
              Cancel leave
            </Button>
          )}
        </div>
      ))}
      {cancel.isError && (
        <p role="alert" className="text-sm text-destructive">
          {text(cancel.error)}
        </p>
      )}
      {leaves.isError && (
        <p role="alert" className="text-sm text-destructive">
          Your leave could not be loaded. It will retry shortly.
        </p>
      )}
      <Dialog open={open} onOpenChange={(next) => !add.isPending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Take leave</DialogTitle>
            <DialogDescription>
              The Founder sees this in the attendance table straight away and can approve it there.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={submit}>
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="take-leave-from">From</Label>
                <Input
                  id="take-leave-from"
                  type="date"
                  required
                  value={from}
                  onChange={(event) => {
                    setFrom(event.target.value);
                    if (event.target.value > to) setTo(event.target.value);
                  }}
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="take-leave-to">To</Label>
                <Input
                  id="take-leave-to"
                  type="date"
                  required
                  min={from}
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="take-leave-kind">Reason</Label>
              <select
                id="take-leave-kind"
                className="min-h-11 w-full rounded-md border bg-background px-2 text-base sm:text-sm"
                value={kind}
                onChange={(event) => setKind(event.target.value)}
              >
                {kinds.map((entry) => (
                  <option key={entry}>{entry}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="take-leave-note">Details{kind === "Other" ? "" : " (optional)"}</Label>
              <Input
                id="take-leave-note"
                value={note}
                maxLength={500}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
            {(invalid || add.isError) && (
              <p role="alert" className="text-sm text-destructive">
                {invalid || text(add.error)}
              </p>
            )}
            <Button type="submit" className="min-h-11 w-full" disabled={add.isPending}>
              {add.isPending ? "Sending…" : "Send leave"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
