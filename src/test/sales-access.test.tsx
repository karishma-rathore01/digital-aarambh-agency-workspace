import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ work: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("@/components/workspace/sales-activity-tracker", () => ({
  SalesActivityTracker: () => <p>Sales form</p>,
}));
vi.mock("@/lib/workspace-mvp.functions", () => ({ getMyDailyWork: api.work }));
import { DepartmentSalesReport } from "@/components/workspace/daily-work-and-leave";
import { WorkspaceRole } from "@/components/workspace/workspace-role";

const mount = () =>
  render(
    <WorkspaceRole.Provider value="member">
      <QueryClientProvider client={new QueryClient()}>
        <DepartmentSalesReport founder={false} />
      </QueryClientProvider>
    </WorkspaceRole.Provider>,
  );

describe("sales tools", () => {
  beforeEach(() => vi.clearAllMocks());
  it("are available to a Sales & Marketing intern", async () => {
    api.work.mockResolvedValue({ classification: { seniority: "intern", department: "sales_marketing" } });
    mount();
    expect(await screen.findByText("Sales form")).toBeInTheDocument();
  });
  it("explain why they are missing for other departments", async () => {
    api.work.mockResolvedValue({ classification: { seniority: "intern", department: "video_editor" } });
    mount();
    expect(await screen.findByText(/ask the Founder to set your department/)).toBeInTheDocument();
    expect(screen.queryByText("Sales form")).not.toBeInTheDocument();
  });
  it("offer a retry instead of a blank page when loading fails", async () => {
    api.work.mockRejectedValue(new Error("Offline"));
    mount();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
