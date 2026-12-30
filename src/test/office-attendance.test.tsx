import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ clock: vi.fn(), challenge: vi.fn(), proof: vi.fn(), report: vi.fn(), leaves: vi.fn(), request: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("@/lib/office-proof-client", () => ({ getOfficeProof: api.proof }));
vi.mock("@/lib/workspace-mvp.functions", () => ({
  syncOfficeClock: api.clock,
  createOfficeChallenge: api.challenge,
  getAttendanceReport: api.report,
  getWorkspaceLeaveRequests: api.leaves,
  requestWorkspaceLeave: api.request,
  cancelMyWorkspaceLeave: vi.fn(),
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
  api.report.mockResolvedValue({ items: [{ minutes: 600 }] });
  api.leaves.mockResolvedValue([]);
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

  it("shows today's working hours and the running month total", async () => {
    const start = new Date(Date.now() - 125 * 60_000).toISOString();
    api.clock.mockResolvedValue({
      network: "verified", proof: "accepted",
      today: { status: "present", clock_in_at: start, clock_out_at: null },
    });
    mount("member");
    expect(await screen.findByText("2h 05m")).toBeInTheDocument();
    expect(await screen.findByText("12h 05m")).toBeInTheDocument();
  });

  it("sends leave without the office Wi-Fi", async () => {
    api.proof.mockResolvedValue({ proof: null, problem: "The Wi-Fi check did not answer." });
    api.clock.mockResolvedValue({ network: "off_network", proof: "missing", today: null });
    api.request.mockResolvedValue(undefined);
    mount("member");
    fireEvent.click(await screen.findByRole("button", { name: "Take leave" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send leave" }));
    await vi.waitFor(() => expect(api.request).toHaveBeenCalledOnce());
    expect(api.request.mock.calls[0]![0].data).toMatchObject({ reason: "Sick leave" });
  });

  it("says On leave today for a request that covers today", async () => {
    api.clock.mockResolvedValue({ network: "off_network", proof: "accepted", today: null });
    api.leaves.mockResolvedValue([
      { id: "l", start_date: "2000-01-01", end_date: "2999-01-01", reason: "Sick leave", status: "pending" },
    ]);
    mount("member");
    expect(await screen.findByText("On leave today")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel leave" })).toBeInTheDocument();
  });
});
