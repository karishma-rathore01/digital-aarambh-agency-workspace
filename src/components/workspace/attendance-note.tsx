import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { StickyNote } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getAttendanceNote, saveAttendanceNote } from "@/lib/workspace-mvp.functions";
import { attendanceNoteLimit } from "@/lib/workspace-mvp";

/** Everyone reads the same note. Only the Founder's attendance table passes `editable`. */
export function AttendanceNote({ editable = false }: { editable?: boolean }) {
  const load = useServerFn(getAttendanceNote);
  const save = useServerFn(saveAttendanceNote);
  const client = useQueryClient();
  const [draft, setDraft] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["attendance-note"],
    queryFn: () => load(),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async () => {
      setDraft(null);
      toast.success("Note saved for everyone");
      await client.invalidateQueries({ queryKey: ["attendance-note"] });
    },
  });
  const note = query.data?.note ?? "";
  if (!editable && !note) return null;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate({ data: { note: draft ?? "" } });
  }
  return (
    <section className="attendance-note" aria-label="Attendance note">
      <StickyNote aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
      {draft === null ? (
        <>
          <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm leading-relaxed">
            {note ||
              (query.isError
                ? "The note could not be loaded."
                : query.isPending
                  ? "Loading note…"
                  : "No note yet. Add one and everyone will see it above their attendance.")}
          </p>
          {editable && query.data && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10"
              aria-label="Edit attendance note"
              onClick={() => {
                mutation.reset();
                setDraft(note);
              }}
            >
              Edit
            </Button>
          )}
        </>
      ) : (
        <form className="min-w-0 flex-1 space-y-2" onSubmit={submit}>
          <Label htmlFor="attendance-note">Note for everyone</Label>
          <Textarea
            id="attendance-note"
            rows={3}
            className="bg-background"
            maxLength={attendanceNoteLimit}
            value={draft}
            disabled={mutation.isPending}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" className="min-h-10" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save note"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-10"
              disabled={mutation.isPending}
              onClick={() => setDraft(null)}
            >
              Cancel
            </Button>
            <span className="text-xs text-muted-foreground">
              {draft.length}/{attendanceNoteLimit}. Leave it empty to remove the note.
            </span>
          </div>
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {mutation.error instanceof Error ? mutation.error.message : "Could not save. Try again."}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
