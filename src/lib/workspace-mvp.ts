import { z } from "zod";

export const modules = [
  "clients",
  "pipeline",
  "team",
  "tasks",
  "calendar",
  "shoots",
  "attendance",
] as const;
export const moduleSchema = z.enum(modules);
export type Module = z.infer<typeof moduleSchema>;

// Attendance statuses are derived for display, not rewritten in storage.
// After the attendance date ends at midnight IST, a clock-in without clock-out is displayed as leave.
// The original record stays intact so a late clock-out or Founder correction restores attendance.
export function indiaAttendanceDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}
export function missingAttendanceClockOut(
  record: { date?: string | null; status?: string | null; clock_in_at?: string | null; clock_out_at?: string | null },
  today: string,
  _now = new Date(),
): boolean {
  if (!record.date || !record.clock_in_at || record.clock_out_at ||
      !["present", "late", "half_day"].includes(record.status ?? "")) return false;
  return record.date < today;
}
export function effectiveAttendanceStatus(
  record: { date?: string | null; status?: string | null; clock_in_at?: string | null; clock_out_at?: string | null },
  today: string,
  now = new Date(),
): string {
  return missingAttendanceClockOut(record, today, now) ? "leave" : (record.status ?? "unknown");
}

export const attendanceSummaryDateSchema = z.object({ date: z.string().date() });

export const attendanceStatuses = [
  "present",
  "absent",
  "late",
  "half_day",
  "leave",
  "holiday",
] as const;
export const scheduleStatuses = ["scheduled", "completed", "cancelled"] as const;
export const stages = ["new", "contacted", "proposal", "won", "lost"] as const;
export const taskStatuses = ["todo", "in_progress", "done"] as const;
export const contentStatuses = ["planned", "in_review", "approved", "published"] as const;
export const clientStatuses = ["active", "paused", "archived"] as const;
export const categories = [
  "Restaurant",
  "Clinic",
  "Jewellery",
  "Resort",
  "Retail",
  "Real Estate",
  "Interior Design",
  "Other",
] as const;
export const contentKinds = ["graphic", "reel", "story"] as const;
export const salesActivities = ["new_call", "follow_up", "interested", "not_interested", "no_response", "details_shared"] as const;
export const channels = ["instagram", "facebook", "linkedin", "youtube", "other"] as const;
const date = z.string().date();
const id = z.string().uuid();
const title = z.string().trim().min(1, "A name is required.").max(160);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time.");
const notes = z.string().trim().max(1000).optional();
const optionalText = z.string().trim().max(250).optional();
const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Use an https:// or http:// link.")
  .optional();

const scheduleFields = {
  title,
  scheduled_on: date,
  starts_at: time.optional(),
  location: optionalText,
  notes,
  client_id: id.optional(),
  assignee_id: id.optional(),
};

export const clientInformationLimit = 4000;

export const createSchema = z.discriminatedUnion("module", [
  z.object({
    module: z.literal("clients"),
    business_name: title,
    category: z.enum(categories),
    contact_name: optionalText,
    phone: optionalText,
    email: z.string().trim().max(254).email().optional(),
    location: optionalText,
    instagram_url: optionalUrl,
    website_url: optionalUrl,
    joined_on: date.optional(),
    client_information: z.string().trim().max(clientInformationLimit).optional(),
    assignee_id: id.optional(),
    assignee_ids: z.array(id).max(50).optional(),
  }),
  z.object({
    module: z.literal("pipeline"),
    title,
    titles: z.array(title).min(1).max(30).optional(),
    contact: optionalText,
    follow_up: date.optional(),
    assignee_id: id.optional(),
  }),
  z.object({ module: z.literal("shoots"), ...scheduleFields }),
  z.object({
    module: z.literal("attendance"),
    member_id: id,
    work_date: date,
    status: z.enum(attendanceStatuses),
    notes,
  }),
  z.object({ module: z.literal("team"), email: z.string().trim().max(254).email() }),
  z.object({
    module: z.literal("tasks"),
    titles: z.array(title).min(1).max(30),
    details: z.string().trim().max(4000).optional(),
    client_id: id.optional(), // Backward compatibility for existing callers.
    client_ids: z.array(id).max(50).optional(),
    assignee_ids: z.array(id).max(50).optional(),
    due_on: date.optional(),
  }),
  z.object({
    module: z.literal("calendar"),
    title,
    titles: z.array(title).min(1).max(30).optional(),
    client_id: id,
    assignee_id: id.optional(),
    scheduled_on: date,
    channel: z.enum(channels).optional(),
    channels: z.array(z.enum(channels)).min(1).max(channels.length),
    content_kind: z.enum(contentKinds),
  }),
]);

export const updateSchema = z.discriminatedUnion("module", [
  z.object({ module: z.literal("clients"), id, status: z.enum(clientStatuses) }),
  z.object({ module: z.literal("pipeline"), id, status: z.enum(stages) }),
  z.object({ module: z.literal("tasks"), id, status: z.enum(taskStatuses) }),
  z.object({ module: z.literal("calendar"), id, status: z.enum(contentStatuses) }),
  z.object({ module: z.literal("shoots"), id, status: z.enum(scheduleStatuses) }),
]);

export const listSchema = z.object({
  module: moduleSchema,
  month: z
    .string()
    .regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
    .optional(),
});
export const taskDetailsSchema = z.object({ id, details: z.string().trim().max(4000) });
export const assignmentSchema = z.object({
  module: z.enum(["clients", "pipeline"]),
  id,
  assignee_id: id.nullable(),
  assignee_ids: z.array(id).max(50).optional(),
});
export const bulkClientAssignmentSchema = z.object({ member_id: id, client_ids: z.array(id).min(1).max(50) });
export const urgentCreateSchema = z.object({ title, due_on: date.optional() });
export const urgentResolveSchema = z.object({ id });
export const urgentPinSchema = z.object({ id, pinned: z.boolean() });
export type Assignment = z.infer<typeof assignmentSchema>;
export type UrgentNotice = { id: string; title: string; due_on: string | null; is_pinned: boolean };
export type CreateItem = z.infer<typeof createSchema>;
export type UpdateItem = z.infer<typeof updateSchema>;

export type Item = {
  id: string;
  title: string;
  detail?: string | null;
  status?: string;
  date?: string | null;
  posted_at?: string | null;
  client_id?: string | null;
  assignee_id?: string | null;
  assignee_ids?: string[];
  clock_in_at?: string | null;
  clock_out_at?: string | null;
  is_graphic?: boolean;
  channels?: string[];
  content_kind?: string;
};
export type Choice = { id: string; name: string };
export type WorkspaceView = {
  role: "founder" | "member";
  items: Item[];
  clients: Choice[];
  people: Choice[];
};
export const isShared = (module: Module) => module !== "team";
export const memberCanCreate = (module: Module) => isShared(module) && module !== "attendance";
export const isSchedule = (module: Module): module is "shoots" => module === "shoots";
export function monthBounds(month: string) {
  const year = Number(month.slice(0, 4));
  const n = Number(month.slice(5, 7));
  return [
    `${month}-01`,
    `${n === 12 ? year + 1 : year}-${String(n === 12 ? 1 : n + 1).padStart(2, "0")}-01`,
  ] as const;
}

export function canUpdateStatus(role: "founder" | "member", input: UpdateItem) {
  return (
    role === "founder" ||
    input.module === "tasks" ||
    input.module === "pipeline" ||
    (isSchedule(input.module) && input.status !== "cancelled") ||
    input.module === "calendar"
  );
}

export const specificClientSchema = z.object({ id });
export const saveClientInformationSchema = z.object({
  id,
  information: z.string().trim().max(clientInformationLimit),
});
export const clientNotesLimit = 2000;
export const saveClientNotesSchema = z.object({
  id,
  notes: z.string().trim().max(clientNotesLimit),
});
export const clientCountLimit = 9999;
const clientCount = z.number().int().min(0).max(clientCountLimit);
export const clientCountKinds = ["graphics", "shoots"] as const;
export type ClientCountKind = (typeof clientCountKinds)[number];
/** `counts: null` removes the correction and goes back to the calculated count. */
export const saveClientCountsSchema = z.object({
  id,
  kind: z.enum(clientCountKinds),
  counts: z
    .object({ completed: clientCount, total: clientCount })
    .refine((value) => value.completed <= value.total, "Completed cannot be more than the total.")
    .nullable(),
});
export type ClientCountsInput = z.infer<typeof saveClientCountsSchema>;
export const tagGraphicSchema = z.object({ id, is_graphic: z.boolean() });
export const officeClockSchema = z.object({ action: z.enum(["in", "out"]), proof: z.string().max(4096).nullable() });

export const officeNetworkSetupSchema = z.object({ enroll: z.boolean(), proof: z.string().max(4096).nullable() });
export type OfficeAddressSource = "wifi" | "manual" | "restored" | "imported";
export type OfficeMatch = "not_configured" | "verified" | "off_network";
export type OfficeNetworkView = {
  network: OfficeMatch;
  /** This device sent a valid proof, so its connection can be registered. */
  canEnroll: boolean;
  proof: "accepted" | "rejected" | "missing";
};
export const officeChallengeSchema = z.object({ purpose: z.enum(["status", "enroll", "in", "out"]) });
const attendanceClockFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  timeZoneName: "short",
});
export const attendanceTime = (value: string) => attendanceClockFormat.format(new Date(value));

const editableAttendanceTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Enter a valid time in IST.");
export const attendanceTimeEditSchema = z.object({
  id,
  clockIn: editableAttendanceTime.optional(),
  clockOut: editableAttendanceTime.optional(),
});
export type AttendanceTimeEdit = z.infer<typeof attendanceTimeEditSchema>;

const seenTime = z.string().max(64).nullable();
export const attendanceDaySchema = z.object({
  member_id: id,
  date: z.string().date(),
  status: z.enum(attendanceStatuses),
  clockIn: editableAttendanceTime.optional(),
  clockOut: editableAttendanceTime.optional(),
  /** What the Founder was looking at, so a clock out made meanwhile is never overwritten. */
  seen: z.object({ clock_in_at: seenTime, clock_out_at: seenTime }).nullable(),
});
export type AttendanceDayInput = z.infer<typeof attendanceDaySchema>;
export const attendanceMonthSchema = z.object({
  month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
});
/** Leave, absence and holidays have no working time. */
export const statusHasTimes = (status: string) => ["present", "late", "half_day"].includes(status);

const attendanceInputFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
export const attendanceInputTime = (value?: string | null) =>
  value ? attendanceInputFormat.format(new Date(value)) : "";

export function resolveAttendanceTimes(
  record: { work_date: string; clock_in_at: string | null; clock_out_at: string | null },
  edit: AttendanceTimeEdit,
) {
  const resolve = (time: string | undefined, current: string | null) => {
    if (!time) return current;
    const localTime = time.length === 5 ? `${time}:00` : time;
    if (attendanceInputTime(current) === localTime) return current;
    return new Date(`${record.work_date}T${localTime}+05:30`).toISOString();
  };
  const clock_in_at = resolve(edit.clockIn, record.clock_in_at);
  const clock_out_at = resolve(edit.clockOut, record.clock_out_at);
  if (clock_out_at && (!clock_in_at || Date.parse(clock_out_at) < Date.parse(clock_in_at))) {
    throw new Error("Clock-out must be at or after clock-in on the attendance date.");
  }
  return { clock_in_at, clock_out_at };
}

export const deleteWorkspaceRecordSchema = z.object({
  module: z.enum(["clients", "pipeline", "tasks", "calendar", "shoots", "attendance", "team", "urgent"]),
  id,
});
export type DeleteWorkspaceRecord = z.infer<typeof deleteWorkspaceRecordSchema>;

export const salesActivitySchema = z.object({
  customer_name: title,
  contact: optionalText,
  activity_date: date,
  activity: z.enum(salesActivities),
  remarks: z.string().trim().max(2000).optional(),
  next_follow_up: date.optional(),
});
export const salesActivityListSchema = z.object({
  month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
});
export type SalesActivityInput = z.infer<typeof salesActivitySchema>;
export type SalesActivityRecord = SalesActivityInput & { id: string; member_id: string; posted_by: string; created_at: string };

// One daily numeric report per member; follow-up details stay structured and date-specific.
export const dailyFollowUpSchema = z.object({
  customer_name: title,
  next_follow_up: date,
  remarks: z.string().trim().min(1).max(2000),
});
export const dailySalesReportSchema = z.object({
  report_date: date,
  new_calls: z.number().int().min(0).max(100000),
  interested: z.number().int().min(0).max(100000),
  not_interested: z.number().int().min(0).max(100000),
  no_response: z.number().int().min(0).max(100000),
  details_shared: z.number().int().min(0).max(100000),
  follow_ups: z.array(dailyFollowUpSchema).max(100),
});
export type DailySalesReportInput = z.infer<typeof dailySalesReportSchema>;
export type DailySalesReport = DailySalesReportInput & {
  id: string; member_id: string; posted_by: string; updated_at: string;
};

// Daily attendance-led planning, role classification and leave approval.
export const dailyPlanHistorySchema = z.object({
  month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
});
export const dailyPlanSchema = z.object({
  tasks: z.array(z.string().trim().min(1).max(160)).min(1).max(20),
});
export const memberClassificationSchema = z.object({
  member_id: id,
  seniority: z.enum(["lead_member", "team_member", "intern"]),
  department: z.enum(["video_editor", "web_it_developer", "sales_marketing", "graphic_designer"]),
});
export const leaveRequestSchema = z.object({
  start_date: date, end_date: date, reason: z.string().trim().min(5).max(1000),
}).refine((entry) => {
  const start = Date.parse(`${entry.start_date}T00:00:00Z`);
  const end = Date.parse(`${entry.end_date}T00:00:00Z`);
  return end >= start && end - start <= 30 * 86400000;
}, "Leave requests must cover 1–31 days in order.");
export const leaveReviewSchema = z.object({ id, decision: z.enum(["approved", "rejected"]) });
export const leaveDeleteSchema = z.object({ id });
const pastDate = z.string().date().refine((value) => value <= indiaAttendanceDate(), "Choose a date that has already passed.");
/** A joining date may be in the future; the limit only catches mistyped years. */
export const lastJoiningDate = "2099-12-31";
const joiningDate = z.string().date().refine((value) => value <= lastJoiningDate, "Check the year of the joining date.");
export const attendanceNoteLimit = 300;
export const attendanceNoteSchema = z.object({ note: z.string().trim().max(attendanceNoteLimit) });
export const memberIdSchema = z.object({ id });
export const memberDetailsSchema = z
  .object({
    member_id: id,
    /** Left out until ops/workspace-member-details.sql has been run. */
    dates: z.object({ joined_on: joiningDate.nullable(), date_of_birth: pastDate.nullable() }).optional(),
    work: memberClassificationSchema.omit({ member_id: true }).optional(),
  })
  .refine(
    ({ dates }) => !dates?.joined_on || !dates.date_of_birth || dates.date_of_birth < dates.joined_on,
    "Date of birth must be before the joining date.",
  );
export type MemberDetailsInput = z.infer<typeof memberDetailsSchema>;
export type DailyPlanInput = z.infer<typeof dailyPlanSchema>;
export type MemberClassificationInput = z.infer<typeof memberClassificationSchema>;
export type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;
export type LeaveReviewInput = z.infer<typeof leaveReviewSchema>;
