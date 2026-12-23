import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), saveInfo: vi.fn(), saveCounts: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/workspace-mvp.functions", () => ({
  getWorkspaceClient: api.load,
  updateWorkspaceClientNotes: api.save,
  updateWorkspaceClientInformation: api.saveInfo,
  updateWorkspaceClientCounts: api.saveCounts,
}));

import { ClientDetails } from "@/components/workspace/client-details";

const noteId = "5121e164-2684-49ce-974e-768ed191eecf";
const workspaceFixture = (notes?: string, information = "") => ({
  client: { category: "Interiors", location: "Bhilai", status: "active", workspace_notes: notes, workspace_information: information },
  graphics: { completed: 2, total: 4, edited: false },
  shoots: { completed: 1, total: 2, edited: true },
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

describe("shared client information", () => {
  beforeEach(() => vi.resetAllMocks());

  it("lets a member add information and view it instantly", async () => {
    api.load.mockResolvedValue(workspaceFixture());
    api.saveInfo.mockResolvedValue(undefined);
    const dialog = await openDetails(false);
    fireEvent.click(await dialog.findByRole("button", { name: "Add information" }));
    fireEvent.change(dialog.getByRole("textbox", { name: "Client information" }), {
      target: { value: " Brand guidelines: use cream. " },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Save information" }));
    expect(await dialog.findByText("Information saved.")).toBeInTheDocument();
    expect(dialog.getByText("Brand guidelines: use cream.")).toBeInTheDocument();
    expect(api.saveInfo).toHaveBeenCalledWith({
      data: { id: noteId, information: "Brand guidelines: use cream." },
    });
  });

  it("keeps Founder-only notes private from member editing while allowing shared info", async () => {
    api.load.mockResolvedValue(workspaceFixture("Founder note", "Shared description"));
    const dialog = await openDetails(false);
    expect(await dialog.findByText("Shared description")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Edit information" })).toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: "Edit notes" })).not.toBeInTheDocument();
  });
});

describe("graphics and shoots counts", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([true, false])("can be edited directly (founder: %s)", async (founder) => {
    api.load.mockResolvedValue(workspaceFixture());
    api.saveCounts.mockResolvedValue({ completed: 7, total: 10, edited: true });
    const dialog = await openDetails(founder);
    fireEvent.click(await dialog.findByRole("button", { name: "Edit graphics count" }));
    const done = dialog.getByRole("spinbutton", { name: "Graphics completed" });
    fireEvent.change(done, { target: { value: "7" } });
    expect(dialog.getByRole("alert")).toHaveTextContent("cannot be more than the total");
    expect(dialog.getByRole("button", { name: "Save count" })).toBeDisabled();
    fireEvent.change(dialog.getByRole("spinbutton", { name: "Graphics total" }), {
      target: { value: "10" },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Save count" }));
    expect(await dialog.findByText("7 / 10")).toBeInTheDocument();
    expect(dialog.getByText("1 / 2")).toBeInTheDocument();
    expect(api.saveCounts).toHaveBeenCalledWith({
      data: { id: noteId, kind: "graphics", counts: { completed: 7, total: 10 } },
    });
  });

  it("can return an edited count to the automatic one", async () => {
    api.load.mockResolvedValue(workspaceFixture());
    api.saveCounts.mockResolvedValue({ completed: 0, total: 1, edited: false });
    const dialog = await openDetails(true);
    fireEvent.click(await dialog.findByRole("button", { name: "Edit shoots count" }));
    fireEvent.click(dialog.getByRole("button", { name: "Go back to the automatic count" }));
    expect(await dialog.findByText("0 / 1")).toBeInTheDocument();
    expect(api.saveCounts).toHaveBeenCalledWith({
      data: { id: noteId, kind: "shoots", counts: null },
    });
  });
});
