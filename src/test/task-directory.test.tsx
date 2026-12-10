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
vi.mock("@/components/workspace/delete-record-button", () => ({ DeleteRecordButton: () => null }));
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
    expect(screen.getByText("Edit reel")).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "In Progress" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Status for Review content" })).toHaveValue("todo");
    expect(screen.getByRole("combobox", { name: "Status for Edit reel" })).toHaveValue("done");
    fireEvent.click(screen.getByRole("button", { name: /Alice/ }));
    expect(screen.getByText("Design poster")).toBeInTheDocument();
    expect(screen.getByText("Review content")).toBeInTheDocument();
    expect(screen.queryByText("Edit reel")).not.toBeInTheDocument();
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
    expect(screen.getByText("Design poster")).toBeInTheDocument();
    expect(screen.queryByText("Review content")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
  it("filters completed tasks and saves completion using the existing task endpoint", async () => {
    api.update.mockResolvedValueOnce(undefined);
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Completed · 1/ }));
    expect(screen.getByText("Edit reel")).toBeInTheDocument();
    expect(screen.queryByText("Design poster")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /To Do · 2/ }));
    expect(screen.getByText("Design poster")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Status for Design poster" }), {
      target: { value: "done" },
    });
    await vi.waitFor(() =>
      expect(api.update).toHaveBeenCalledWith({
        data: { module: "tasks", id: "1", status: "done" },
      }),
    );
  });
  it("allows reopening a completed task and reports errors without claiming completion", async () => {
    api.update.mockRejectedValueOnce(new Error("Offline"));
    mount();
    fireEvent.change(screen.getByRole("combobox", { name: "Status for Edit reel" }), {
      target: { value: "todo" },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Offline");
    expect(screen.getByRole("combobox", { name: "Status for Edit reel" })).toHaveValue("done");
  });
  it("keeps a failed task detail draft in the editor", async () => {
    api.save.mockRejectedValueOnce(new Error("Offline"));
    mount();
    const record = screen.getByText("Design poster").closest("article")!;
    const view = within(record);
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
});
