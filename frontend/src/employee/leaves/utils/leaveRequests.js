import { getOrganizationDate } from "@/employee/holidays/holidayDates";

export const label = code => code.toLowerCase().replaceAll("_", " ").replace(/\b[a-z]/g, c => c.toUpperCase());
export const days = value => value == null ? "Unavailable" : value + (value === 1 ? " day" : " days");
export const timestamp = value => new Date(value).toLocaleString("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
});

export function application({ leaveType, startDate, endDate, durationType, reason }) {
  return { leaveType, startDate, endDate, durationType, reason: reason.trim() };
}

export function leaveDays(fromDate, toDate) {
  return (Date.parse(toDate) - Date.parse(fromDate)) / 86400000 + 1;
}

function calendarDate(value) {
  return /^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

export function validation(form, config, today = getOrganizationDate()) {
  const { leaveType, startDate, endDate, reason, durationType } = form;
  const { policy, leaveTypes, durationTypes } = config;
  if (!leaveTypes.some(item => item.code === leaveType)) return "Select a leave type.";
  if (!durationTypes.includes(durationType) || (!policy.allowHalfDay && durationType !== "FULL_DAY"))
    return "Select a supported duration.";
  if (!calendarDate(startDate) || !calendarDate(endDate)) return "Enter valid start and end dates.";
  if (endDate < startDate) return "End date cannot precede start date.";
  if (durationType !== "FULL_DAY" && startDate !== endDate) return "Half-day leave requires one date.";
  if (!policy.allowBackdatedRequests && startDate < today) return "Leave cannot start in the past.";
  if (!policy.allowCrossYearRequests && startDate.slice(0, 4) !== endDate.slice(0, 4))
    return "Select dates within one calendar year.";
  if (leaveDays(startDate, endDate) > policy.maxRequestCalendarDays)
    return "Select at most " + policy.maxRequestCalendarDays + " calendar days.";
  if ((Date.parse(endDate) - Date.parse(today)) / 86400000 > policy.maxAdvanceDays)
    return "Leave must end within " + policy.maxAdvanceDays + " days of today.";
  if (typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 500)
    return "Enter a reason of 5 to 500 characters.";
  return "";
}

export function canSubmit(preview, form, today) {
  return preview?.result.canApply === true && preview.result.conflicts.length === 0 &&
    preview.key === JSON.stringify(application(form)) && preview.date === today;
}

export function conflictText(item) {
  const fallback = {
    LEAVE_REQUEST_NOT_PENDING: "This request is no longer pending.",
    BALANCE_NOT_PROVISIONED: "Your paid balance is unavailable for this year.",
    HALF_DAY_ATTENDANCE_REVIEW_REQUIRED: "Check attendance for this half-day request.",
  };
  const message = item?.message || fallback[item?.code] || "Leave is unavailable for this selection.";
  return item?.date ? item.date + " - " + message : message;
}

export function leaveError(error, mutation = false) {
  const { status, data } = error.response ?? {};
  if (mutation && (!status || status >= 500 || status === 408))
    return "We could not confirm this action. Check the request history before trying again.";
  if (status === 409 || status === 400) {
    return data?.errors?.length ? data.errors.map(conflictText).join(" ") :
      data?.message || "Check the request and try again.";
  }
  return ({
    401: "Sign in again to continue.", 403: "You do not have permission for this action.",
    404: "The employee or leave request is unavailable.", 413: "The request is too large.",
    415: "Unsupported request format.", 503: "Leave service is temporarily unavailable.",
  })[status] || "Could not load leave information. Please retry.";
}

export const canCancel = (request, allowed) => Boolean(allowed && request?.status === "PENDING");
export const updateFilters = (filters, patch) => ({ ...filters, page: 1, ...patch });
