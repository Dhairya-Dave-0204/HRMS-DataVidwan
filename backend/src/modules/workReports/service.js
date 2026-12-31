import { env } from "#src/config/environment";
import { ApiError } from "#src/utils/ApiError";

import { PERMISSIONS as p } from "#src/constants/permissions";
import {
  REPORT_POLICY as policy,
  REPORT_SECTIONS,
  reportingEligibility,
} from "#src/config/workReport";

import {
  organizationTime,
  parseCalendarDate,
  isCanonicalDate,
} from "#src/modules/attendance/utils/attendance.utils";

import { Employee } from "#src/modules/employees/models/employee.model";
import { Attendance } from "#src/modules/attendance/models/attendance.model";

import { isOrganizationHoliday } from "#src/modules/holidays/services/holiday.service";

import { coverageForDay } from "#src/modules/leaves/services/leaveCoverage.service";
import {
  leaveTransaction,
  resolveEmployee,
} from "#src/modules/leaves/services/leaveTransaction";

import { DailyWorkReport as Report } from "#src/modules/workReports/models/dailyWorkReport.model";
import { storageReady } from "#src/modules/workReports/storage";

const dateKey = (date) => date.toISOString().slice(0, 10);
function fail(code, status = 409) {
  throw new ApiError(status, code, [{ code }]);
}

export function serializeReport(r) {
  if (!r) return null;
  return {
    id: String(r._id),
    reportDate: dateKey(r.reportDate),
    ...Object.fromEntries(REPORT_SECTIONS.map((k) => [k, r[k]])),
    status: r.status,
    version: r.__v,
    submittedAt: r.submittedAt?.toISOString() ?? null,
    managerFeedback: r.managerFeedback
      ? {
          remarks: r.managerFeedback.remarks,
          reviewedAt: r.managerFeedback.reviewedAt.toISOString(),
        }
      : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function eligibility(employee, date, today) {
  if (
    employee.joiningDate != null &&
    (!(employee.joiningDate instanceof Date) ||
      !isCanonicalDate(employee.joiningDate))
  )
    fail("Invalid joining date.", 500);
  const { start } = reportingEligibility(
    employee.joiningDate,
    env.DWR_ROLLOUT_DATE,
  );
  const age = (today - date) / 86400000;
  const reason = !env.DWR_ROLLOUT_DATE
    ? "DWR_NOT_CONFIGURED"
    : !start
      ? "DWR_JOINING_DATE_MISSING"
      : date < start
        ? "DWR_ELIGIBILITY_NOT_STARTED"
        : age < 0
          ? "DWR_FUTURE_DATE"
          : age > policy.historicalDays
            ? "DWR_HISTORICAL_WINDOW_EXCEEDED"
            : null;
  return { start, age, boundary: reason };
}

async function context(
  employee,
  date,
  today,
  session,
  eligibilityState = eligibility(employee, date, today),
) {
  const { start, age, boundary } = eligibilityState;
  const holiday = await isOrganizationHoliday(date, session);
  const dayType = holiday
    ? "HOLIDAY"
    : policy.workingDays.includes(date.getUTCDay())
      ? "WORKING_DAY"
      : "WEEKLY_OFF";
  const days =
    (await coverageForDay(employee._id, date, session))?.approvedDays ?? 0;
  const attendance = await Attendance.findOne({
    employeeId: employee._id,
    date,
  })
    .select("clockInAt clockOutAt requiresWorkReport")
    .session(session)
    .lean();
  if (
    attendance &&
    (date > today ||
      !(attendance.clockInAt instanceof Date) ||
      !Number.isFinite(+attendance.clockInAt) ||
      (attendance.clockOutAt != null &&
        (!(attendance.clockOutAt instanceof Date) ||
          !Number.isFinite(+attendance.clockOutAt) ||
          attendance.clockOutAt < attendance.clockInAt)))
  )
    fail("Invalid attendance record.", 500);
  const reason =
    boundary ??
    (holiday
      ? "DWR_HOLIDAY"
      : dayType === "WEEKLY_OFF"
        ? "DWR_WEEKLY_OFF"
        : days === 1
          ? "DWR_APPROVED_FULL_DAY_LEAVE"
          : null);
  const attendanceStatus = !attendance
    ? "NOT_CLOCKED_IN"
    : attendance.clockOutAt
      ? "CLOCKED_OUT"
      : age === 0
        ? "CLOCKED_IN"
        : "INCOMPLETE";
  return {
    start,
    reason,
    dayType,
    days,
    attendanceStatus,
    required: attendance?.requiresWorkReport === true,
  };
}

export const currentDay = (now) =>
  parseCalendarDate(organizationTime(now, policy.timezone).date);

function actions(auth, report, reason, active) {
  return {
    canUpdateDraft:
      !reason &&
      report?.status === "DRAFT" &&
      auth.permissions.includes(p.WORK_REPORT_UPDATE_OWN),
    canSubmitIndependently:
      !reason &&
      !active &&
      report?.status === "DRAFT" &&
      auth.permissions.includes(p.WORK_REPORT_SUBMIT_OWN),
    unavailableReason: reason,
    independentSubmissionUnavailableReason:
      reason ?? (active ? "ACTIVE_ATTENDANCE_REQUIRES_CLOCK_OUT" : null),
  };
}

export async function draftAvailability(auth, employee, report, today) {
  if (report.status === "SUBMITTED")
    return actions(auth, report, "DWR_ALREADY_SUBMITTED", false);
  try {
    const state = eligibility(employee, report.reportDate, today);
    if (state.boundary) return actions(auth, report, state.boundary, false);
    const ctx = await context(employee, report.reportDate, today, null, state);
    const reason =
      ctx.reason ?? ((await storageReady()) ? null : "DWR_STORAGE_NOT_READY");
    return actions(auth, report, reason, ctx.attendanceStatus === "CLOCKED_IN");
  } catch {
    // Optional calendar context must never hide an otherwise valid owned report.
    return actions(auth, report, "DWR_AVAILABILITY_UNAVAILABLE", false);
  }
}

export async function todayReport(auth, now = new Date()) {
  const employee = await Employee.findOne({ userId: auth.userId })
    .select("_id joiningDate")
    .lean();
  if (!employee) throw new ApiError(404, "Employee not found.");
  const date = currentDay(now);
  const ctx = await context(employee, date, date, null);
  const report = await Report.findOne({
    employeeId: employee._id,
    reportDate: date,
  }).lean();
  const ready = await storageReady();
  const reason = ctx.reason ?? (!ready ? "DWR_STORAGE_NOT_READY" : null);
  const active = ctx.attendanceStatus === "CLOCKED_IN";
  return {
    date: dateKey(date),
    timezone: policy.timezone,
    isConfigured: Boolean(env.DWR_ROLLOUT_DATE),
    effectiveStartDate: ctx.start ? dateKey(ctx.start) : null,
    isEligible: Boolean(ctx.start && date >= ctx.start),
    dayType: ctx.dayType,
    status:
      report?.status ??
      (!ctx.start || date < ctx.start
        ? "NOT_ELIGIBLE"
        : ctx.reason
          ? "NOT_REQUIRED"
          : "NOT_STARTED"),
    attendanceStatus: ctx.attendanceStatus,
    approvedLeaveCoverage: { days: ctx.days },
    canCreateDraft:
      !reason && !report && auth.permissions.includes(p.WORK_REPORT_CREATE_OWN),
    ...actions(auth, report, reason, active),
    requiresClockOutSubmission:
      active && ctx.required && report?.status !== "SUBMITTED",
    report: serializeReport(report),
    policy: {
      maxSectionLength: policy.maxSectionLength,
      maxHistoricalDays: policy.historicalDays,
    },
    serverTime: now.toISOString(),
  };
}

export async function mutateReport(
  action,
  userId,
  id,
  input,
  now = new Date(),
) {
  if (!(await storageReady())) fail("DWR_STORAGE_NOT_READY", 503);
  return leaveTransaction(async (session) => {
    const employee = await resolveEmployee({ userId }, session);
    const owned = { employeeId: employee._id };
    const report =
      action === "create"
        ? new Report({
            ...owned,
            reportDate: input.reportDate,
            ...input.sections,
          })
        : await Report.findOne({ ...owned, _id: id }).session(session);
    if (!report) throw new ApiError(404, "Report not found.");
    if (!report.isNew) {
      if (report.status !== "DRAFT") fail("DWR_ALREADY_SUBMITTED");
      if (
        report.__v !== input.version ||
        input.version >= Number.MAX_SAFE_INTEGER
      )
        fail("DWR_VERSION_CONFLICT");
    }
    const ctx = await context(
      employee,
      report.reportDate,
      currentDay(now),
      session,
    );
    if (ctx.reason) fail(ctx.reason);
    if (
      report.isNew &&
      (await Report.exists({ ...owned, reportDate: report.reportDate }).session(
        session,
      ))
    )
      fail("DWR_ALREADY_EXISTS");
    if (action === "submit") {
      if (ctx.attendanceStatus === "CLOCKED_IN")
        fail("ACTIVE_ATTENDANCE_REQUIRES_CLOCK_OUT");
      if (!REPORT_SECTIONS.some((key) => report[key]?.trim()))
        fail("DWR_EMPTY_REPORT", 400);
      report.status = "SUBMITTED";
      report.submittedAt = now;
    } else report.set(input.sections);
    await report.validate();
    if (report.isNew) {
      try {
        await report.save({ session });
      } catch (error) {
        if (
          error.code === 11000 &&
          JSON.stringify(error.keyPattern) ===
            JSON.stringify({ employeeId: 1, reportDate: -1 })
        )
          fail("DWR_ALREADY_EXISTS");
        throw error;
      }
      return { report: serializeReport(report) };
    }
    const changes =
      action === "submit"
        ? { status: "SUBMITTED", submittedAt: now }
        : input.sections;
    const updated = await Report.findOneAndUpdate(
      { ...owned, _id: id, status: "DRAFT", __v: input.version },
      { $set: changes, $inc: { __v: 1 } },
      { session, returnDocument: "after" },
    ).lean();
    if (!updated) fail("DWR_VERSION_CONFLICT");
    if (
      updated.__v !== input.version + 1 ||
      updated.status !== report.status ||
      !updated._id.equals(report._id) ||
      !updated.employeeId.equals(employee._id) ||
      +updated.reportDate !== +report.reportDate ||
      +updated.submittedAt !== +report.submittedAt ||
      REPORT_SECTIONS.some((key) => updated[key] !== report[key])
    )
      fail("Invalid persisted work report.", 500);
    return { report: serializeReport(updated) };
  });
}
