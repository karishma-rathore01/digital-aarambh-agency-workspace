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

/**
 * Totals from the 1st of the month up to today.
 * - Absent: a finished working day with no record. Sundays, today and days before `from` never count.
 * - Leave: recorded leave, plus requests still waiting for approval.
 * - A finished day with no clock out is counted on its own, because its hours are unknown.
 */
export function monthTotals(input: {
  month: string;
  today: string;
  from: string;
  days: AttendanceDay[];
  leaves: LeaveSpan[];
}): AttendanceTotals {
  const { month, today, from, leaves } = input;
  const byDate = new Map(input.days.map((day) => [day.date, day]));
  const totals: AttendanceTotals = { present: 0, absent: 0, leave: 0, noClockOut: 0, minutes: 0 };
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  for (let number = 1; number <= length; number += 1) {
    const date = `${month}-${String(number).padStart(2, "0")}`;
    if (date > today) break;
    const day = byDate.get(date);
    if (day) {
      if (missingAttendanceClockOut(day, today)) totals.noClockOut += 1;
      else if (["present", "late", "half_day"].includes(day.status)) {
        totals.present += 1;
        totals.minutes += workedMinutes(day.clock_in_at, day.clock_out_at);
      } else if (day.status === "leave") totals.leave += 1;
      else if (day.status === "absent") totals.absent += 1;
    } else if (leaves.some((leave) => leave.start_date <= date && leave.end_date >= date))
      totals.leave += 1;
    else if (
      date < today &&
      date >= from &&
      new Date(Date.UTC(year, monthNumber - 1, number)).getUTCDay() !== 0
    )
      totals.absent += 1;
  }
  return totals;
}
