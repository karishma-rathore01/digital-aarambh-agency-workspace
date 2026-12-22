import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ clock: vi.fn(), challenge: vi.fn(), proof: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("@/lib/office-proof-client", () => ({ getOfficeProof: api.proof }));
vi.mock("@/lib/workspace-mvp.functions", () => ({
  syncOfficeClock: api.clock,
  createOfficeChallenge: api.challenge,
  listFounderAttendanceSummary: vi.fn(),
}));
vi.mock("@/components/workspace/delete-record-button", () => ({ DeleteRecordButton: () => null }));
import { OfficeAttendance } from "@/components/workspace/office-attendance";
import { WorkspaceRole } from "@/components/workspace/workspace-role";

const mount = (role: "founder" | "member") =>
  render(
    <WorkspaceRole.Provider value={role}>
      <QueryClientProvider client={new QueryClient()}>
        <OfficeAttendance memberId="me" />
      </QueryClientProvider>
    </WorkspaceRole.Provider>,
  );
beforeEach(() => {
  vi.clearAllMocks();
  api.proof.mockResolvedValue({ proof: "signed", problem: null });
});

describe("My attendance", () => {
  it("renders nothing and sends no clock request for a Founder", async () => {
    const { container } = mount("founder");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(container).toBeEmptyDOMElement();
    expect(api.proof).not.toHaveBeenCalled();
    expect(api.clock).not.toHaveBeenCalled();
  });

  it("can be retried by a member who is off the office Wi-Fi", async () => {
    api.clock.mockResolvedValue({ network: "off_network", proof: "accepted", today: null });
    mount("member");
    const retry = await screen.findByRole("button", { name: "Check Wi-Fi and clock in" });
    expect(screen.getByText("Not on office Wi-Fi")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clock out" })).not.toBeInTheDocument();
    fireEvent.click(retry);
    await vi.waitFor(() => expect(api.clock).toHaveBeenCalledTimes(2));
  });
});
