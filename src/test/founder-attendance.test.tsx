import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ list: vi.fn(), report: vi.fn(), save: vi.fn(), review: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("@/lib/workspace-mvp.functions", () => ({
  listFounderAttendanceSummary: api.list,
  getAttendanceReport: api.report,
  saveWorkspaceAttendanceDay: api.save,
  reviewWorkspaceLeave: api.review,
  deleteWorkspaceLeave: vi.fn(),
}));
vi.mock("@/components/workspace/delete-record-button", () => ({ DeleteRecordButton: () => null }));
import { FounderAttendance } from "@/components/workspace/founder-attendance";
import { indiaAttendanceDate } from "@/lib/workspace-mvp";
import { monthDays, monthTotals } from "@/lib/attendance-report";

const today = indiaAttendanceDate();
const base = { id: null, recorded: null, reason: null, leave: null, clock_in_at: null, clock_out_at: null, status: "unmarked" };
const clockIn = new Date(Date.now() - 60 * 60_000).toISOString();
const person = (member_id: string, name: string) => {
  const days = monthDays({
    month: today.slice(0, 7), today, from: today, leaves: [],
    days: [{ date: today, status: member_id === "p" ? "present" : "leave", clock_in_at: null, clock_out_at: null }],
  });
  return { member_id, name, ...monthTotals(days), days };
};
const row = async (name: string) => within((await screen.findByRole("cell", { name })).closest("tr")!);

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  api.save.mockResolvedValue(undefined);
  api.review.mockResolvedValue(undefined);
  api.list.mockResolvedValue({
    date: today,
    items: [
      { ...base, member_id: "p", name: "Priya", id: "1", recorded: "present", status: "present", clock_in_at: clockIn },
      { ...base, member_id: "n", name: "Neha" },
      { ...base, member_id: "k", name: "Karan", status: "leave",
        leave: { id: "v", start_date: today, end_date: today, reason: "Sick leave", status: "pending" } },
    ],
  });
  api.report.mockResolvedValue({ month: today.slice(0, 7), items: [person("p", "Priya"), person("k", "Karan")] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FounderAttendance founderId="boss" />
    </QueryClientProvider>,
  );
});

describe("Founder attendance", () => {
  it("marks leave, clocks out and approves leave directly from the row", async () => {
    fireEvent.click((await row("Neha")).getByRole("button", { name: "Leave: Neha" }));
    await vi.waitFor(() =>
      expect(api.save.mock.calls[0]![0].data).toEqual({ member_id: "n", date: today, status: "leave", seen: null }));
    fireEvent.click((await row("Priya")).getByRole("button", { name: "Clock out: Priya" }));
    await vi.waitFor(() =>
      expect(api.save.mock.calls[1]![0].data).toMatchObject({
        member_id: "p", status: "present", seen: { clock_in_at: clockIn, clock_out_at: null },
      }));
    fireEvent.click((await row("Karan")).getByRole("button", { name: "Approve: Karan" }));
    await vi.waitFor(() =>
      expect(api.review.mock.calls[0]![0].data).toEqual({ id: "v", decision: "approved" }));
  });

  it("opens the chosen day for every member below the calendar", async () => {
    fireEvent.click(await screen.findByRole("button", { name: /: 1 present, 1 leave$/ }));
    expect(await screen.findByRole("cell", { name: "Neha" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Working hours" })).toBeInTheDocument();
  });

  it("shows the monthly report in the same table, then one member's days to manage", async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Monthly report" }));
    expect(screen.queryByRole("columnheader", { name: "Clock in" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("table")).toHaveLength(1);
    const karan = await row("Karan");
    expect(karan.getByText("1 day")).toBeInTheDocument();
    fireEvent.click(karan.getByRole("button", { name: "View days: Karan" }));
    fireEvent.click(await screen.findByRole("button", { name: /: Leave$/ }));
    expect(await screen.findByRole("dialog", { name: "Karan" })).toBeInTheDocument();
  });
});
