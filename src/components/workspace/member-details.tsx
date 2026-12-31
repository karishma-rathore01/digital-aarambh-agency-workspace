import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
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
import { formatWorked } from "@/lib/attendance-report";
import { getWorkspaceMemberDetails, saveWorkspaceMemberDetails } from "@/lib/workspace-mvp.functions";
import { indiaAttendanceDate, lastJoiningDate, memberDetailsSchema } from "@/lib/workspace-mvp";
import { departments, nameFor, seniorities } from "./daily-work-and-leave";

type Details = Awaited<ReturnType<typeof getWorkspaceMemberDetails>>;
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" });
const shown = (value: string) => dateFormat.format(new Date(`${value}T00:00:00Z`));
const text = (error: unknown) => (error instanceof Error ? error.message : "Please try again.");
const field = "min-h-11 w-full min-w-0 rounded-md border bg-background px-2 text-base sm:text-sm";

export function MemberDetails({
  id,
  name,
  open: controlled,
  onOpenChange,
}: {
  id: string;
  name: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const setOpen = onOpenChange ?? setOwn;
  const [editing, setEditing] = useState(false);
  const load = useServerFn(getWorkspaceMemberDetails);
  const query = useQuery({
    queryKey: ["workspace-mvp", "founder", "member-details", id],
    queryFn: () => load({ data: { id } }),
    enabled: open,
    retry: false,
  });
  const data = query.data;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setEditing(false);
      }}
    >
      <DialogTrigger asChild>
        <button type="button" className="member-link" aria-label={`Open details for ${name}`}>
          {name}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh_-_1rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            {data?.access === "founder" ? "Founder" : "Details, attendance and completed work"}
          </DialogDescription>
        </DialogHeader>
        {query.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            Loading details…
          </p>
        )}
        {query.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {text(query.error)}
            </p>
            <Button type="button" variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {data && editing && <EditDetails data={data} onDone={() => setEditing(false)} />}
        {data && !editing && (
          <div className="space-y-5">
            <dl className="detail-list border-t">
              <dt>Name</dt>
              <dd>{data.name}</dd>
              <dt>Email</dt>
              <dd>{data.email ? <a className="underline" href={`mailto:${data.email}`}>{data.email}</a> : "Not added"}</dd>
              <dt>Date of birth</dt>
              <dd>{data.dateOfBirth ? shown(data.dateOfBirth) : "Not added"}</dd>
              <dt>Joining date</dt>
              <dd>
                {shown(data.joinedOn)}
                {data.joinedOn > indiaAttendanceDate() && (
                  <span className="block text-xs font-normal text-muted-foreground">Not joined yet</span>
                )}
                {!data.joinedSaved && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    Account creation date. Edit to set the real one.
                  </span>
                )}
              </dd>
              <dt>Role</dt>
              <dd>{data.access === "founder" ? "Founder" : nameFor(data.seniority ?? undefined, seniorities)}</dd>
              {data.access !== "founder" && (
                <>
                  <dt>Department</dt>
                  <dd>{nameFor(data.department ?? undefined, departments)}</dd>
                </>
              )}
            </dl>
            <dl className="stat-row is-three">
              {(
                [
                  ...(data.attendance
                    ? ([
                        ["Present", data.attendance.present],
                        ["Absent", data.attendance.absent],
                        ["Leave", data.attendance.leave],
                        ["No clock out", data.attendance.noClockOut],
                        ["Working hours", formatWorked(data.attendance.minutes)],
                      ] as const)
                    : []),
                  ["Tasks completed", data.tasks.completed],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Attendance and hours count from the joining date
              {data.recordsBeforeJoining > 0 &&
                `, so ${data.recordsBeforeJoining} earlier attendance record${data.recordsBeforeJoining === 1 ? " is" : "s are"} not included`}
              . {data.tasks.pending} task{data.tasks.pending === 1 ? "" : "s"} still
              pending. Deleted tasks are not counted.
            </p>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" /> Edit details
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditDetails({ data, onDone }: { data: Details; onDone: () => void }) {
  const client = useQueryClient();
  const save = useServerFn(saveWorkspaceMemberDetails);
  const [invalid, setInvalid] = useState("");
  const today = indiaAttendanceDate();
  const member = data.access !== "founder";
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      toast.success("Details saved");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["workspace-mvp"] }),
        client.invalidateQueries({ queryKey: ["workspace-team-classifications"] }),
      ]);
      onDone();
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "") || null;
    const parsed = memberDetailsSchema.safeParse({
      member_id: data.id,
      dates: data.ready ? { joined_on: value("joined"), date_of_birth: value("birth") } : undefined,
      // Someone without a saved role stays that way unless both are chosen.
      work: value("seniority") && value("department")
        ? { seniority: value("seniority"), department: value("department") }
        : undefined,
    });
    if (!parsed.success) return setInvalid(parsed.error.issues[0]?.message ?? "Check the details.");
    setInvalid("");
    mutation.mutate({ data: parsed.data });
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      {data.ready ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="member-birth">Date of birth</Label>
            <Input id="member-birth" name="birth" type="date" max={today} defaultValue={data.dateOfBirth ?? ""} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="member-joined">Joining date</Label>
            <Input id="member-joined" name="joined" type="date" max={lastJoiningDate} defaultValue={data.joinedSaved ? data.joinedOn : ""} />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            The joining date can be in the future. Attendance and working hours start on that day, and anything recorded
            before it is kept but not counted. If it is empty, the account creation date is used.
          </p>
        </div>
      ) : (
        <p className="rounded-lg bg-muted p-3 text-sm">
          To save the date of birth and joining date, first run ops/workspace-member-details.sql in Supabase.
        </p>
      )}
      {member && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="member-seniority">Role</Label>
            <select id="member-seniority" name="seniority" className={field} defaultValue={data.seniority ?? ""}>
              {!data.seniority && <option value="">Not specified</option>}
              {seniorities.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="member-department">Department</Label>
            <select id="member-department" name="department" className={field} defaultValue={data.department ?? ""}>
              {!data.department && <option value="">Not specified</option>}
              {departments.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {(invalid || mutation.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {invalid || text(mutation.error)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="min-h-11" disabled={mutation.isPending || (!data.ready && !member)}>
          {mutation.isPending ? "Saving…" : "Save details"}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={mutation.isPending} onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
