import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/workspace-mvp.functions", () => ({
  getWorkspaceClient: api.load,
  updateWorkspaceClientNotes: api.save,
}));

import { ClientDetails } from "@/components/workspace/client-details";

const noteId = "5121e164-2684-49ce-974e-768ed191eecf";
const workspaceFixture = (notes?: string) => ({
  client: { category: "Interiors", location: "Bhilai", status: "active", workspace_notes: notes },
  graphicsCompleted: 2,
  graphicsTotal: 4,
  shootsCompleted: 1,
  shootsTotal: 2,
});
async function openDetails(founder: boolean) {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ClientDetails id={noteId} title="Test client" founder={founder} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open Test client details and notes" }));
  return within(await screen.findByRole("dialog"));
}

describe("client notes", () => {
  beforeEach(() => vi.resetAllMocks());

  it("lets a Founder save notes on the selected client and see the new text", async () => {
    api.load.mockResolvedValue(workspaceFixture());
    api.save.mockResolvedValue(undefined);
    const dialog = await openDetails(true);
    fireEvent.click(await dialog.findByRole("button", { name: "Add notes" }));
    fireEvent.change(dialog.getByLabelText("Extra client information"), {
      target: { value: " Send a draft on Thursday. " },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Save notes" }));
    expect(await dialog.findByText("Notes saved.")).toBeInTheDocument();
    expect(dialog.getByText("Send a draft on Thursday.")).toBeInTheDocument();
    expect(api.save).toHaveBeenCalledWith({
      data: { id: noteId, notes: "Send a draft on Thursday." },
    });
  });

  it("keeps a failed draft in the editor", async () => {
    api.load.mockResolvedValue(workspaceFixture("Existing note"));
    api.save.mockRejectedValue(new Error("Offline"));
    const dialog = await openDetails(true);
    fireEvent.click(await dialog.findByRole("button", { name: "Edit notes" }));
    fireEvent.change(dialog.getByLabelText("Extra client information"), {
      target: { value: "Keep this draft" },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Save notes" }));
    await waitFor(() =>
      expect(dialog.getByRole("alert")).toHaveTextContent("Your draft is still here"),
    );
    expect(dialog.getByLabelText("Extra client information")).toHaveValue("Keep this draft");
  });

  it("shows saved notes to members without any edit controls", async () => {
    api.load.mockResolvedValue(workspaceFixture("Shared working note"));
    const dialog = await openDetails(false);
    expect(await dialog.findByText("Shared working note")).toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: /add notes|edit notes/i })).not.toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();
  });
});
