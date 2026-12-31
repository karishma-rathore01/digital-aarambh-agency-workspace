import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ list: vi.fn(), report: vi.fn(), save: vi.fn(), review: vi.fn(), note: vi.fn(), saveNote: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-router", () => ({ Link: () => null }));
vi.mock("@/lib/workspace-mvp.functions", () => ({
  listFounderAttendanceSummary: api.list,
  getAttendanceReport: api.report,
  saveWorkspaceAttendanceDay: api.save,
  reviewWorkspaceLeave: api.review,
  deleteWorkspaceLeave: vi.fn(),
  getAttendanceNote: api.note,
  saveAttendanceNote: api.saveNote,
}));
vi.mock("@/components/workspace/delete-record-button", () => ({ DeleteRecordButton: () => null }));
import { FounderAttendance } from "@/components/workspace/founder-attendance";
import { indiaAttendanceDate } from "@/lib/workspace-mvp";
import { choose, openEdit } from "./choose";
import { monthDays, monthTotals } from "@/lib/attendance-report";

const today = indiaAttendanceDate();
const base = { joinedOn: "2026-01-01", id: null, recorded: null, reason: null, leave: null, clock_in_at: null, clock_out_at: null, status: "unmarked", work: [] as unknown[] };
const task = { id: "t1", title: "Edit resort reel", status: "done", client: "Lotus Resort", details: "Use drone shots", due_on: today, added_at: `${today}T10:00:00+05:30`, completed_at: null };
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
  api.note.mockResolvedValue({ note: "Office closes at 6 pm" });
  api.saveNote.mockResolvedValue(undefined);
  api.list.mockResolvedValue({
    date: today,
    items: [
      { ...base, member_id: "p", name: "Priya", id: "1", recorded: "present", status: "present", clock_in_at: clockIn,
        work: [task, { ...task, id: "t2", title: "Post story", status: "todo", client: null, details: null }] },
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
  it("marks leave, clocks out and approves leave from each member's Edit menu", async () => {
    await choose("Neha", "On leave");
    await vi.waitFor(() =>
      expect(api.save.mock.calls[0]![0].data).toMatchObject({ member_id: "n", date: today, status: "leave", seen: null }));
    await choose("Priya", "Clock out now");
    await vi.waitFor(() =>
      expect(api.save.mock.calls[1]![0].data).toMatchObject({
        member_id: "p", status: "present", seen: { clock_in_at: clockIn, clock_out_at: null },
      }));
    await choose("Karan", "Approve leave");
    await vi.waitFor(() =>
      expect(api.review.mock.calls[0]![0].data).toEqual({ id: "v", decision: "approved" }));
  });

  it("counts each member's tasks for the day and opens their details", async () => {
    const button = await screen.findByRole("button", { name: "2 tasks by Priya, 1 completed" });
    expect((await row("Neha")).getByText("No tasks")).toBeInTheDocument();
    expect(screen.queryByText("Edit resort reel")).not.toBeInTheDocument();
    fireEvent.click(button);
    const work = within(screen.getByRole("region", { name: "Work by Priya" }));
    expect(work.getByText("Edit resort reel")).toBeInTheDocument();
    expect(work.getByText("Use drone shots")).toBeInTheDocument();
    expect(work.getByText(/Lotus Resort, Added 10:00/)).toBeInTheDocument();
    expect(work.getByText("Pending")).toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.queryByRole("region", { name: "Work by Priya" })).not.toBeInTheDocument();
  });

  it("offers the same options for everyone, and disables the ones that cannot apply", async () => {
    await openEdit("Neha");
    expect(screen.getByRole("menuitem", { name: "Clock out now" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("menuitem", { name: "Clock in now" })).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByRole("menuitem", { name: "Delete record" })).not.toBeInTheDocument();
  });

  it("asks before leave would remove recorded times", async () => {
    await choose("Priya", "On leave");
    expect(await screen.findByRole("dialog", { name: "Priya" })).toHaveTextContent("removes the recorded clock in");
    expect(api.save).not.toHaveBeenCalled();
  });

  it("lets the Founder change the note everyone sees", async () => {
    expect(await screen.findByText("Office closes at 6 pm")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit attendance note" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Note for everyone" }), { target: { value: "Holiday on Friday" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await vi.waitFor(() =>
      expect(api.saveNote.mock.calls[0]![0]).toEqual({ data: { note: "Holiday on Friday" } }));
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
