import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  assignmentSchema,
  taskDetailsSchema,
  dailyPlanSchema, dailyPlanHistorySchema, memberClassificationSchema, leaveRequestSchema, leaveReviewSchema, leaveDeleteSchema,
  salesActivitySchema,
  salesActivityListSchema,
  dailySalesReportSchema,
  bulkClientAssignmentSchema,
  attendanceTimeEditSchema,
  attendanceSummaryDateSchema,
  createSchema,
  deleteWorkspaceRecordSchema,
  listSchema,
  officeClockSchema,
  officeChallengeSchema,
  officeNetworkSetupSchema,
  saveClientInformationSchema,
  saveClientNotesSchema,
  saveClientCountsSchema,
  attendanceDaySchema,
  attendanceMonthSchema,
  attendanceNoteSchema,
  memberDetailsSchema,
  memberIdSchema,
  specificClientSchema,
  tagGraphicSchema,
  updateSchema,
  urgentCreateSchema,
  urgentPinSchema,
  urgentResolveSchema,
} from "./workspace-mvp";

export const listWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => listSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { listItems } = await import("./workspace-mvp.server");
    return listItems(context, data.module, data.month, false, true);
  });

export const createWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => createSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { createItem } = await import("./workspace-mvp.server");
    await createItem(context, data);
  });

export const saveWorkspaceTaskDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => taskDetailsSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { saveTaskDetails } = await import("./workspace-mvp.server");
    await saveTaskDetails(context, data.id, data.details);
  });

export const updateWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => updateSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { updateItem } = await import("./workspace-mvp.server");
    await updateItem(context, data);
  });

export const assignWorkspaceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => assignmentSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { assignItem } = await import("./workspace-mvp.server");
    await assignItem(context, data);
  });

export const assignMultipleClients = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => bulkClientAssignmentSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { assignClientsBulk } = await import("./workspace-mvp.server");
    await assignClientsBulk(context, data.member_id, data.client_ids);
  });

export const listWorkspaceUrgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listUrgentNotices } = await import("./workspace-mvp.server");
    return listUrgentNotices(context);
  });

export const publishWorkspaceUrgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => urgentCreateSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { publishUrgentNotice } = await import("./workspace-mvp.server");
    await publishUrgentNotice(context, data);
  });

export const pinWorkspaceUrgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => urgentPinSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { pinUrgentNotice } = await import("./workspace-mvp.server");
    await pinUrgentNotice(context, data.id, data.pinned);
  });

export const resolveWorkspaceUrgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => urgentResolveSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { resolveUrgentNotice } = await import("./workspace-mvp.server");
    await resolveUrgentNotice(context, data.id);
  });

export const syncOfficeClock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => officeClockSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { officeClock } = await import("./workspace-mvp.server");
    return officeClock(context, data.action, data.proof);
  });

export const getWorkspaceClient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => specificClientSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { clientDetails } = await import("./workspace-mvp.server");
    return clientDetails(context, data.id);
  });

export const updateWorkspaceClientInformation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => saveClientInformationSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { saveClientInformation } = await import("./workspace-mvp.server");
    await saveClientInformation(context, data.id, data.information);
  });

export const updateWorkspaceClientNotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => saveClientNotesSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { saveClientNotes } = await import("./workspace-mvp.server");
    await saveClientNotes(context, data.id, data.notes);
  });

export const updateWorkspaceClientCounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => saveClientCountsSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { saveClientCounts } = await import("./workspace-mvp.server");
    return saveClientCounts(context, data);
  });

export const updateWorkspaceGraphicTag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => tagGraphicSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { tagGraphic } = await import("./workspace-mvp.server");
    await tagGraphic(context, data.id, data.is_graphic);
  });

export const listFounderAttendanceSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => attendanceSummaryDateSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { founderAttendanceSummary } = await import("./workspace-mvp.server");
    return founderAttendanceSummary(context, data.date);
  });

export const listFounderAttendanceToday = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listItems } = await import("./workspace-mvp.server");
    return listItems(context, "attendance", undefined, true);
  });

export const configureOfficeNetwork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => officeNetworkSetupSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { officeNetworkSetup } = await import("./workspace-mvp.server");
    return officeNetworkSetup(context, data.enroll, data.proof);
  });

export const correctWorkspaceAttendanceTimes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => attendanceTimeEditSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { correctAttendanceTimes } = await import("./workspace-mvp.server");
    await correctAttendanceTimes(context, data);
  });

export const removeWorkspaceRecord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => deleteWorkspaceRecordSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { deleteWorkspaceRecord } = await import("./workspace-mvp.server");
    await deleteWorkspaceRecord(context, data);
  });

export const createOfficeChallenge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => officeChallengeSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { newOfficeChallenge } = await import("./workspace-mvp.server");
    return newOfficeChallenge(context, data.purpose);
  });

export const listWorkspaceSalesActivity = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .validator((value:unknown) => salesActivityListSchema.parse(value))
  .handler(async ({context,data}) => {
    const {listSalesActivity} = await import("./workspace-mvp.server");
    return listSalesActivity(context,data.month);
  });

export const createWorkspaceSalesActivity = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .validator((value:unknown) => salesActivitySchema.parse(value))
  .handler(async ({context,data}) => {
    const {addSalesActivity} = await import("./workspace-mvp.server");
    await addSalesActivity(context,data);
  });

export const listWorkspaceDailySales = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .validator((value:unknown) => salesActivityListSchema.parse(value))
  .handler(async ({context,data}) => {
    const {listDailySalesReports} = await import("./workspace-mvp.server");
    return listDailySalesReports(context,data.month);
  });

export const saveWorkspaceDailySales = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .validator((value:unknown) => dailySalesReportSchema.parse(value))
  .handler(async ({context,data}) => {
    const {saveDailySalesReport} = await import("./workspace-mvp.server");
    await saveDailySalesReport(context,data);
  });

export const getMyDailyWork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { myDailyWork } = await import("./workspace-mvp.server");
    return myDailyWork(context);
  });

export const getMyDailyPlanHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => dailyPlanHistorySchema.parse(value))
  .handler(async ({ context, data }) => {
    const { myDailyPlanHistory } = await import("./workspace-mvp.server");
    return myDailyPlanHistory(context, data.month);
  });

export const submitMyDailyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => dailyPlanSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { saveDailyPlan } = await import("./workspace-mvp.server");
    await saveDailyPlan(context, data);
  });

export const getWorkspacePeopleClassifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listClassifications } = await import("./workspace-mvp.server");
    return listClassifications(context);
  });

export const saveWorkspaceMemberClassification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => memberClassificationSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { saveClassification } = await import("./workspace-mvp.server");
    await saveClassification(context, data);
  });

export const getAttendanceNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { readAttendanceNote } = await import("./workspace-mvp.server");
    return readAttendanceNote(context);
  });

export const saveAttendanceNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => attendanceNoteSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { writeAttendanceNote } = await import("./workspace-mvp.server");
    await writeAttendanceNote(context, data.note);
  });

export const getWorkspaceMemberDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => memberIdSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { memberDetails } = await import("./workspace-mvp.server");
    return memberDetails(context, data.id);
  });

export const saveWorkspaceMemberDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => memberDetailsSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { saveMemberDetails } = await import("./workspace-mvp.server");
    await saveMemberDetails(context, data);
  });

export const getWorkspaceLeaveRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { listLeaveRequests } = await import("./workspace-mvp.server");
    return listLeaveRequests(context);
  });

export const requestWorkspaceLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => leaveRequestSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { requestLeave } = await import("./workspace-mvp.server");
    await requestLeave(context, data);
  });

export const reviewWorkspaceLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => leaveReviewSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { reviewLeave } = await import("./workspace-mvp.server");
    await reviewLeave(context, data);
  });

export const cancelMyWorkspaceLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => leaveDeleteSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { cancelMyLeave } = await import("./workspace-mvp.server");
    await cancelMyLeave(context, data.id);
  });

export const saveWorkspaceAttendanceDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => attendanceDaySchema.parse(value))
  .handler(async ({ context, data }) => {
    const { saveAttendanceDay } = await import("./workspace-mvp.server");
    await saveAttendanceDay(context, data);
  });

export const getAttendanceReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => attendanceMonthSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { attendanceReport } = await import("./workspace-mvp.server");
    return attendanceReport(context, data.month);
  });

export const deleteWorkspaceLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => leaveDeleteSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { deleteLeave } = await import("./workspace-mvp.server");
    await deleteLeave(context, data.id);
  });

export const getFounderDailyPlans = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((value: unknown) => attendanceSummaryDateSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { founderDailyPlans } = await import("./workspace-mvp.server");
    return founderDailyPlans(context, data.date);
  });
