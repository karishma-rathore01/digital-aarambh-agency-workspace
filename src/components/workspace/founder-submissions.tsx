import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Inbox, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listFounderInbox,
  reviewFounderSubmission,
  submitToFounder,
} from "@/lib/workspace-submissions.functions";
import {
  submissionCategories,
  submissionSchema,
  type InboxInput,
} from "@/lib/workspace-submissions";
import { useWorkspaceRole } from "./workspace-role";

const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
const inboxKey = ["workspace-mvp", "founder-inbox"] as const;
const timeFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
const filters = { pending: "Pending review", reviewed: "Reviewed", all: "All" } as const;

export function SubmitToFounder() {
  const role = useWorkspaceRole();
  const send = useServerFn(submitToFounder);
  const [open, setOpen] = useState(false);
  const [validation, setValidation] = useState("");
  const mutation = useMutation({ mutationFn: send, onSuccess: () => setOpen(false) });
  if (role !== "member") return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation("");
    const raw = new FormData(event.currentTarget);
    const parsed = submissionSchema.safeParse(Object.fromEntries(raw));
    if (!parsed.success) return setValidation(parsed.error.issues[0]?.message ?? "Check the form.");
    mutation.mutate({ data: parsed.data });
  }

  return (
    <section
      aria-label="Submit to Founder"
      className="space-y-4 rounded-2xl border bg-card p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <LockKeyhole className="size-5 text-primary" />
            Submit to Founder
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Send a private update. Only the Founder can view it after submission.
          </p>
        </div>
        <Button
          variant="outline"
          aria-expanded={open}
          disabled={mutation.isPending}
          onClick={() => {
            mutation.reset();
            setValidation("");
            setOpen(!open);
          }}
        >
          {open ? "Close form" : "New submission"}
        </Button>
      </div>
      {mutation.isSuccess && !open && (
        <p role="status" className="text-sm font-medium text-primary">
          Submission sent to the Founder.
        </p>
      )}
      {open && (
        <form onSubmit={submit} className="space-y-4">
          <fieldset disabled={mutation.isPending} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
              <div className="space-y-1">
                <Label htmlFor="submission-category">Category</Label>
                <select
                  id="submission-category"
                  name="category"
                  className={field}
                  defaultValue="work_update"
                >
                  {Object.entries(submissionCategories)
                    .filter(([value]) => value !== "meeting")
                    .map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="submission-title">Title</Label>
                <Input id="submission-title" name="title" required maxLength={160} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="submission-details">Details</Label>
              <textarea
                id="submission-details"
                name="details"
                required
                maxLength={4000}
                rows={5}
                className={field}
              />
            </div>
            <Button type="submit">{mutation.isPending ? "Sending…" : "Send privately"}</Button>
          </fieldset>
          {(validation || mutation.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {validation || "Could not send the submission. Try again."}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

export function FounderInbox() {
  const role = useWorkspaceRole();
  const list = useServerFn(listFounderInbox);
  const review = useServerFn(reviewFounderSubmission);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<InboxInput["filter"]>("pending");
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [...inboxKey, filter, page],
    queryFn: () => list({ data: { filter, page } }),
    enabled: role === "founder",
    refetchInterval: 30_000,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: review,
    onSuccess: async () => {
      if (filter === "pending" && query.data?.entries.length === 1 && page > 0) setPage(page - 1);
      await Promise.all([
        client.invalidateQueries({ queryKey: inboxKey }),
        client.invalidateQueries({ queryKey: ["workspace-mvp", "team-work"] }),
      ]);
    },
  });
  if (role !== "founder") return null;
  return (
    <section
      aria-label="Founder inbox"
      className="space-y-4 rounded-2xl border bg-card p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Inbox className="size-5 text-primary" />
            Founder inbox
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Private submissions from your team.</p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="inbox-filter">Filter</Label>
          <select
            id="inbox-filter"
            className={field}
            value={filter}
            onChange={(event) => {
              setPage(0);
              setFilter(event.target.value as InboxInput["filter"]);
            }}
          >
            {Object.entries(filters).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {query.isPending && <p role="status">Loading private submissions…</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          Could not load the inbox.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          Could not mark the submission reviewed.
        </p>
      )}
      {query.data?.entries.length === 0 && (
        <p className="text-sm text-muted-foreground">No submissions in this view.</p>
      )}
      {query.data?.entries.map((item) => (
        <article key={item.id} className="space-y-2 rounded-xl border bg-background p-4">
          <p className="break-words text-xs text-muted-foreground">
            {item.memberName} · {submissionCategories[item.category]} ·{" "}
            {timeFormat.format(new Date(item.created_at))} IST
          </p>
          <h3 className="break-words font-semibold">{item.title}</h3>
          <p className="whitespace-pre-wrap break-words text-sm">{item.details}</p>
          {item.reviewed_at ? (
            <p className="text-xs font-medium text-muted-foreground">Reviewed</p>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ data: { id: item.id } })}
            >
              Mark reviewed
            </Button>
          )}
        </article>
      ))}
      {(page > 0 || query.data?.hasNext) && (
        <div className="flex items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={page === 0 || query.isFetching}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span className="text-sm">Page {page + 1}</span>
          <Button
            size="sm"
            variant="outline"
            disabled={!query.data?.hasNext || query.isFetching || page >= 10000}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
