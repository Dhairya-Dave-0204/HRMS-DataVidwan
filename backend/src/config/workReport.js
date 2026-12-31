import { ATTENDANCE_CONFIG } from "#src/config/attendance";

import {
  calendarDate,
  isCanonicalDate,
  organizationTime,
  parseCalendarDate,
} from "#src/modules/attendance/utils/attendance.utils";

export const REPORT_STATUS = Object.freeze({
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
});
export const REPORT_SECTIONS = Object.freeze([
  "completedTasks",
  "ongoingActivities",
  "pendingWork",
  "challenges",
]);
export const REPORT_POLICY = Object.freeze({
  timezone: ATTENDANCE_CONFIG.timezone,
  workingDays: ATTENDANCE_CONFIG.workingDays,
  maxSectionLength: 2000,
  historicalDays: 3,
  allowFuture: false,
  reportsPerDay: 1,
  allowDrafts: true,
  allowSubmittedEdits: false,
  attachmentsEnabled: false,
});

export function clockOutEnforcement(value) {
  if (value === undefined || value === "false") return false;
  if (value === "true") return true;
  throw new Error("DWR_REQUIRE_ON_CLOCK_OUT expects true or false.");
}

export function rolloutDate(value) {
  return value == null || value === "" ? null : parseCalendarDate(value);
}

export function reportingEligibility(joiningDate, rollout) {
  if (!rollout) return { state: "NOT_CONFIGURED" };
  try {
    const joined = calendarDate(joiningDate);
    if (joined && isCanonicalDate(joined)) {
      return {
        state: "CONFIGURED",
        start: new Date(Math.max(joined, rollout)),
      };
    }
  } catch {
    /* Missing or malformed personnel data requires correction. */
  }
  return { state: "INVALID_JOINING_DATE" };
}

export function withinReportingWindow(reportDate, now, eligibility) {
  const day = calendarDate(reportDate);
  if (!day || !isCanonicalDate(day)) throw new Error("Invalid report date");
  const today = parseCalendarDate(
    organizationTime(now, REPORT_POLICY.timezone).date,
  );
  const age = (today - day) / 86400000;
  return (
    eligibility.state === "CONFIGURED" &&
    day >= eligibility.start &&
    age >= 0 &&
    age <= REPORT_POLICY.historicalDays
  );
}
