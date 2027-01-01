import {
  PERMISSIONS as p,
  hasPermission,
} from "@/core/authorization/permissions";
import { getOrganizationDate } from "@/employee/holidays/holidayDates";

export const sections = {
  completedTasks: ["Completed tasks", "What did you finish?"],
  ongoingActivities: ["Ongoing activities", "What are you working on?"],
  pendingWork: ["Pending work", "What still needs attention?"],
  challenges: ["Challenges", "What blocked progress?"],
};
export const keys = Object.keys(sections);
export const fields = (row) =>
  Object.fromEntries(keys.map((k) => [k, row?.[k] ?? ""]));
export const changes = (values, row) =>
  Object.fromEntries(
    keys
      .filter((k) => values[k] !== (row?.[k] ?? ""))
      .map((k) => [k, values[k].trim()]),
  );
export const trimmed = (values) =>
  Object.fromEntries(keys.map((k) => [k, values[k].trim()]));
export const sameVersion = (a, b) =>
  a?.id === b?.id && a?.version === b?.version && a?.status === b?.status;
export const sameContent = (row, values) =>
  Boolean(row) && keys.every((key) => row[key] === values[key].trim());
export function validate(values, final = false) {
  const errors = {};
  for (const k of keys)
    if (typeof values[k] !== "string" || values[k].length > 2000)
      errors[k] = "Use up to 2,000 characters.";
  if (
    final &&
    !Object.keys(errors).length &&
    !keys.some((k) => values[k].trim())
  )
    errors.form = "Enter work in at least one section before submitting.";
  return errors;
}
export function calendarWindow(today) {
  return Array.from({ length: 4 }, (_, i) =>
    new Date(Date.parse(today + "T00:00:00Z") - i * 86400000)
      .toISOString()
      .slice(0, 10),
  );
}
const format = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});
export const stamp = (value) =>
  value && Number.isFinite(Date.parse(value))
    ? format.format(new Date(value)) + " IST"
    : "—";
export function currentDate(today) {
  return getOrganizationDate(
    new Date(
      Date.parse(today.serverTime) + performance.now() - today.receivedAt,
    ),
  );
}
const reasons = {
  DWR_NOT_CONFIGURED: "Reporting has not been configured yet.",
  DWR_JOINING_DATE_MISSING: "Ask HR to verify your joining date.",
  DWR_ELIGIBILITY_NOT_STARTED: "Reporting has not started for this date.",
  DWR_FUTURE_DATE: "Choose today or an earlier date.",
  DWR_HISTORICAL_WINDOW_EXCEEDED:
    "This draft is outside the three-calendar-day editing window.",
  DWR_HOLIDAY: "Holiday. No ordinary report is required.",
  DWR_WEEKLY_OFF: "Weekly off. No ordinary report is required.",
  DWR_APPROVED_FULL_DAY_LEAVE: "Approved full-day leave covers this date.",
  DWR_STORAGE_NOT_READY:
    "Report storage is unavailable. Retry or contact your administrator.",
  DWR_AVAILABILITY_UNAVAILABLE: "Reporting availability could not be checked.",
  DWR_ALREADY_SUBMITTED: "Submitted reports are locked.",
  DWR_ALREADY_EXISTS: "A report already exists. Review the latest copy.",
  DWR_VERSION_CONFLICT:
    "The saved version changed. Check the latest report before continuing.",
  DWR_ALREADY_SUBMITTED_CONFLICT: "This report has already been submitted.",
  ACTIVE_ATTENDANCE_REQUIRES_CLOCK_OUT:
    "Independent submission is blocked while Attendance is active.",
  DWR_REQUIRED_FOR_CLOCK_OUT: "Finish the daily report to clock out.",
  DWR_CLOCK_OUT_CONFIGURATION_INVALID:
    "Reporting setup is incomplete. Ask HR to verify joining and rollout dates.",
  DWR_CLOCK_OUT_PERMISSIONS_REQUIRED:
    "Reporting access is missing. Contact your administrator.",
  DWR_CLOCK_OUT_STATE_CONFLICT:
    "The required report state changed. Check Attendance again.",
  DWR_INVALID_REPORT_CONTENT:
    "Check all four sections and provide a meaningful update.",
  DWR_EMPTY_REPORT: "Fill in at least one section before submitting.",
};
export const reasonText = (code) =>
  code ? (reasons[code] ?? "Reporting is unavailable for this date.") : "";
export function problem(error) {
  const { status, data } = error?.response ?? {};
  const code = data?.errors?.[0]?.code ?? data?.message;
  if (reasons[code]) return reasons[code];
  return (
    {
      400: "Check the report fields and date.",
      403: "You lack permission for this action.",
      404: "The requested record is unavailable.",
      409: "The saved state changed. Refresh and review it.",
      413: "The encoded request is too large. Shorten your report.",
      503: "Service unavailable. Retry or contact support.",
    }[status] ?? "Could not confirm the latest state. Please refresh."
  );
}
export function dashboardState(data) {
  if (!data) return "Unavailable";
  if (data.isConfigured === false && !data.report) return "Not configured";
  return (
    {
      DRAFT: "Draft saved",
      SUBMITTED: "Submitted",
      NOT_REQUIRED: "Not required",
      NOT_ELIGIBLE: "Not eligible",
      NOT_STARTED: "Not started",
    }[data.status] ?? "Unavailable"
  );
}
export function combinedBody(row, values) {
  const workReport = {
    reportId: row?.id ?? null,
    expectedVersion: row?.version ?? null,
  };
  if (row?.status !== "SUBMITTED") Object.assign(workReport, trimmed(values));
  return { workReport };
}
export function clockAccess(user, row) {
  return [
    p.ATTENDANCE_CREATE_OWN,
    p.WORK_REPORT_READ_OWN,
    ...(row?.status === "SUBMITTED"
      ? []
      : [
          row ? p.WORK_REPORT_UPDATE_OWN : p.WORK_REPORT_CREATE_OWN,
          p.WORK_REPORT_SUBMIT_OWN,
        ]),
  ].every((key) => hasPermission(user, key));
}
export function allowed(user, row, flags) {
  const edit = row
    ? flags.canUpdateDraft && hasPermission(user, p.WORK_REPORT_UPDATE_OWN)
    : flags.canCreateDraft && hasPermission(user, p.WORK_REPORT_CREATE_OWN);
  return {
    edit: Boolean(edit),
    submit: Boolean(
      flags.canSubmitIndependently &&
      hasPermission(user, p.WORK_REPORT_SUBMIT_OWN),
    ),
  };
}
