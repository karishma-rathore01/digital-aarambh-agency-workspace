import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ remove: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/workspace-mvp.functions", () => ({ removeWorkspaceRecord: api.remove }));

import { DeleteRecordButton } from "@/components/workspace/delete-record-button";

const id = "9b922878-f8bf-4d82-80c9-dc40d2038bde";
function renderDelete() {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <DeleteRecordButton module="attendance" id={id} name="Team member" date="2026-11-20" />
    </QueryClientProvider>,
  );
}

describe("record deletion confirmation", () => {
  beforeEach(() => vi.resetAllMocks());

  it("allows cancellation and only sends the selected record after confirmation", async () => {
    api.remove.mockResolvedValue(undefined);
    renderDelete();
    const trigger = screen.getByRole("button", { name: "Delete attendance for Team member" });
    fireEvent.click(trigger);
    let dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("2026-11-20")).toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(trigger);
    dialog = within(await screen.findByRole("alertdialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Delete attendance" }));
    await waitFor(() =>
      expect(api.remove).toHaveBeenCalledExactlyOnceWith({ data: { module: "attendance", id } }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog open and shows a failed deletion", async () => {
    api.remove.mockRejectedValue(new Error("Could not delete the record."));
    renderDelete();
    fireEvent.click(screen.getByRole("button", { name: "Delete attendance for Team member" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Delete attendance" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Could not delete the record.");
    expect(dialog.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });
});
