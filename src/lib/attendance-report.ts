// Shared, pure attendance arithmetic for the member card, Founder table and monthly report.
import { missingAttendanceClockOut } from "./workspace-mvp";

export type AttendanceDay = {
  date: string;
  status: string;
  clock_in_at: string | null;
  clock_out_at: string | null;
};
export type LeaveSpan = { start_date: string; end_date: string };
export type AttendanceTotals = {
  present: number;
  absent: number;
  leave: number;
  noClockOut: number;
  minutes: number;
};

export function workedMinutes(from: string | null, to: string | null) {
  if (!from || !to) return 0;
  return Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 60_000));
}
export const formatWorked = (minutes: number) =>
  `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;

export type DayState =
  | "present"
  | "late"
  | "half_day"
  | "absent"
  | "leave"
  | "holiday"
  | "no_clock_out"
  /** Nothing to report: a Sunday, today before clock in, a future day, or before someone joined. */
  | "none";
export type ReportDay = { date: string; state: DayState; minutes: number };

/**
 * One entry for every date in the month.
 * - Absent: a finished working day with no record. Sundays, today and days before `from` never count.
 * - Nothing before `joined` counts, even if a record exists: attendance and hours start that day.
 * - Leave: recorded leave, plus requests still waiting for approval.
 * - A finished day with no clock out is kept apart, because its hours are unknown.
 */
export function monthDays(input: {
  month: string;
  today: string;
  from: string;
  joined?: string | undefined;
  days: AttendanceDay[];
  leaves: LeaveSpan[];
}): ReportDay[] {
  const { month, today, from, joined = "", leaves } = input;
  const byDate = new Map(input.days.map((day) => [day.date, day]));
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return Array.from({ length }, (_, index): ReportDay => {
    const date = `${month}-${String(index + 1).padStart(2, "0")}`;
    const day = byDate.get(date);
    const entry = (state: DayState, minutes = 0): ReportDay => ({ date, state, minutes });
    if (date > today || date < joined) return entry("none");
    if (day) {
      if (missingAttendanceClockOut(day, today)) return entry("no_clock_out");
      if (["present", "late", "half_day"].includes(day.status))
        return entry(day.status as DayState, workedMinutes(day.clock_in_at, day.clock_out_at));
      return entry(["leave", "absent", "holiday"].includes(day.status) ? (day.status as DayState) : "none");
    }
    if (leaves.some((leave) => leave.start_date <= date && leave.end_date >= date)) return entry("leave");
    const sunday = new Date(Date.UTC(year, monthNumber - 1, index + 1)).getUTCDay() === 0;
    return entry(date < today && date >= from && !sunday ? "absent" : "none");
  });
}

export const wasPresent = (state: DayState) => ["present", "late", "half_day"].includes(state);

export function monthTotals(days: ReportDay[]): AttendanceTotals {
  const count = (test: (state: DayState) => boolean) => days.filter((day) => test(day.state)).length;
  return {
    present: count(wasPresent),
    absent: count((state) => state === "absent"),
    leave: count((state) => state === "leave"),
    noClockOut: count((state) => state === "no_clock_out"),
    minutes: days.reduce((sum, day) => sum + day.minutes, 0),
  };
}
