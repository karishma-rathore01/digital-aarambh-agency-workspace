import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { WorkspaceView } from "@/lib/workspace-mvp";
const api = vi.hoisted(() => ({ save: vi.fn(), update: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/workspace-mvp.functions", () => ({
  saveWorkspaceTaskDetails: api.save,
  updateWorkspaceItem: api.update,
}));
vi.mock("@/components/workspace/delete-record-button", () => ({ DeleteRecordButton: ({ name }: { name: string }) => <button>{`Delete ${name}`}</button> }));
import { TaskDirectory } from "@/components/workspace/task-directory";
const data: WorkspaceView = {
  role: "founder",
  people: [
    { id: "alice", name: "Alice" },
    { id: "bob", name: "Bob" },
  ],
  clients: [{ id: "client", name: "Resort" }],
  items: [
    {
      id: "1",
      title: "Design poster",
      detail: "Use cream",
      status: "todo",
      assignee_ids: ["alice"],
      client_id: "client",
      posted_at: "2026-12-10T05:00:00Z",
    },
    {
      id: "2",
      title: "Edit reel",
      detail: "Export 4K",
      status: "done",
      assignee_ids: ["bob"],
      posted_at: "2026-12-09T05:00:00Z",
    },
    {
      id: "3",
      title: "Review content",
      status: "in_progress",
      assignee_ids: ["alice", "bob"],
      posted_at: "2026-12-09T05:00:00Z",
    },
  ],
};
const row = (title: string) =>
  within(screen.getAllByText(title)[0]!.closest("tr")!);
const listed = (title: string) => screen.queryAllByText(title).length > 0;
function mount(value: WorkspaceView = data) {
  const assign = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TaskDirectory data={value} userId="alice" onAssign={assign} />
    </QueryClientProvider>,
  );
  return assign;
}
describe("Task assignment register", () => {
  it("shows two status choices and filters by selected member", () => {
    const assign = mount();
    expect(listed("Edit reel")).toBe(true);
    expect(screen.queryByRole("option", { name: "In Progress" })).not.toBeInTheDocument();
    expect(row("Review content").getByRole("button", { name: "Mark complete" })).toBeInTheDocument();
    expect(row("Edit reel").getByRole("button", { name: "Reopen" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Alice/ }));
    expect(listed("Design poster")).toBe(true);
    expect(listed("Review content")).toBe(true);
    expect(listed("Edit reel")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Assign task" }));
    expect(assign).toHaveBeenCalledWith("alice");
  });
  it("searches briefs and restricts the edit control to the Founder", () => {
    mount({
      ...data,
      role: "member",
      items: data.items.filter((i) => i.assignee_ids?.includes("alice")),
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Search task details" }), {
      target: { value: "cream" },
    });
    expect(listed("Design poster")).toBe(true);
    expect(listed("Review content")).toBe(false);
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
  it("filters completed tasks and saves completion using the existing task endpoint", async () => {
    api.update.mockResolvedValueOnce(undefined);
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Completed · 1/ }));
    expect(listed("Edit reel")).toBe(true);
    expect(listed("Design poster")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /To Do · 2/ }));
    expect(listed("Design poster")).toBe(true);
    fireEvent.click(row("Design poster").getByRole("button", { name: "Mark complete" }));
    await vi.waitFor(() =>
      expect(api.update).toHaveBeenCalledWith({
        data: { module: "tasks", id: "1", status: "done" },
      }),
    );
  });
  it("allows reopening a completed task and reports errors without claiming completion", async () => {
    api.update.mockRejectedValueOnce(new Error("Offline"));
    mount();
    fireEvent.click(row("Edit reel").getByRole("button", { name: "Reopen" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Update failed");
    expect(row("Edit reel").getByRole("button", { name: "Reopen" })).toBeInTheDocument();
  });
  it("keeps a failed task detail draft in the editor", async () => {
    api.save.mockRejectedValueOnce(new Error("Offline"));
    mount();
    const row = screen.getAllByText("Design poster")[0]!.closest("tr")!;
    const view = within(row.querySelector("article")!);
    fireEvent.click(within(row).getByText("View / edit details"));
    fireEvent.click(view.getByRole("button", { name: "Edit" }));
    fireEvent.change(view.getByRole("textbox", { name: "Task instructions" }), {
      target: { value: "New instructions" },
    });
    fireEvent.click(view.getByRole("button", { name: "Save details" }));
    expect(await view.findByRole("alert")).toHaveTextContent("Offline");
    expect(view.getByRole("textbox", { name: "Task instructions" })).toHaveValue(
      "New instructions",
    );
  });
  it("shows delete beside every task for the Founder", () => {
    mount();
    for (const title of ["Design poster", "Review content", "Edit reel"])
      expect(row(title).getByRole("button", { name: `Delete ${title}` })).toBeInTheDocument();
  });
  it("lets a member delete only a task that is theirs alone", () => {
    const [first] = data.items;
    mount({
      ...data,
      role: "member",
      items: [
        { ...first!, id: "own", title: "My own task", assignee_ids: ["alice"] },
        { ...first!, id: "shared", title: "Shared task", assignee_ids: ["alice", "bob"] },
      ],
    });
    expect(row("My own task").getByRole("button", { name: "Delete My own task" })).toBeInTheDocument();
    expect(row("Shared task").queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
  });
});
