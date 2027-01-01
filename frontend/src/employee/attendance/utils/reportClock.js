import { millisecondsToMidnight, todaySnapshot } from "./calendar";
import {
  sameVersion,
  combinedBody,
  clockAccess,
} from "../../daily-work-report/utils/reports";

export function sameSession(a, b) {
  return Boolean(
    a?.attendance?.id &&
    a.date === b?.date &&
    a.attendance.id === b.attendance?.id &&
    a.attendance.clockInAt === b.attendance.clockInAt,
  );
}
export function requirement(a) {
  const state = a?.workReport;
  if (state === undefined) return false;
  if (state?.requiredForClockOut === false && state.status === "NOT_REQUIRED")
    return false;
  if (
    state?.requiredForClockOut !== true ||
    !["NOT_STARTED", "DRAFT", "SUBMITTED"].includes(state.status)
  )
    throw Error(
      "Reporting status unavailable. Refresh Attendance or contact support.",
    );
  return true;
}
export function assertActive(original, a) {
  if (!sameSession(original, a) || millisecondsToMidnight(a) <= 0)
    throw Error(
      "The date or Attendance session changed. You cannot complete yesterday’s session here.",
    );
  if (a.status !== "CLOCKED_IN" || !a.canClockOut)
    throw Error(
      "Clock-out is unavailable. Refresh Attendance or ask your administrator to check storage and access.",
    );
  if (requirement(original) !== requirement(a))
    throw Error("Reporting requirements changed. Refresh Attendance.");
}
export function verifyEvidence(a, d, user) {
  const r = d?.report;
  const evidence = a.workReport;
  if (
    !requirement(a) ||
    d?.date !== a.date ||
    d.attendanceStatus !== "CLOCKED_IN" ||
    evidence.status !== (r?.status ?? "NOT_STARTED") ||
    evidence.reportId !== (r?.id ?? null) ||
    evidence.version !== (r?.version ?? null) ||
    evidence.requirementSatisfied !== (r?.status === "SUBMITTED") ||
    (r && r.reportDate !== a.date)
  )
    throw Error("Attendance and report state differ. Check again.");
  if (!clockAccess(user, r))
    throw Error(
      "Reporting permission is missing. Ask your administrator to restore access.",
    );
  return r;
}
export function buildClockOut(original, fresh, d, user, base, values) {
  assertActive(original, fresh);
  if (!requirement(fresh)) return undefined;
  const row = verifyEvidence(fresh, d, user);
  if (!sameVersion(base, row))
    throw Error("The report changed. Review the saved version.");
  return combinedBody(row, values);
}
export function clockOutSizeError(body) {
  if (!body) return "";
  // Attendance still applies its own limit to the serialized request.
  const size = new TextEncoder().encode(JSON.stringify(body)).byteLength;
  if (size <= 16 * 1024) return "";
  return (
    "Clock-out allows 16 KiB. This report uses " +
    size.toLocaleString("en-IN") +
    " bytes including JSON. Shorten the text and confirm again."
  );
}
export function completion(original, result, base) {
  const next = todaySnapshot(result);
  if (!sameSession(original, next) || next.status !== "COMPLETED")
    throw Error("Unconfirmed clock-out.");
  if (!requirement(original)) return next;
  const { report, operation, requirementSatisfied } = next.workReport ?? {};
  const existing = base?.status === "SUBMITTED";
  if (
    !requirementSatisfied ||
    operation !==
      (existing
        ? "ALREADY_SUBMITTED"
        : base
          ? "FINALIZED_DRAFT"
          : "CREATED_AND_SUBMITTED") ||
    report?.status !== "SUBMITTED" ||
    report.reportDate !== original.date ||
    !report.id ||
    (base && report.id !== base.id) ||
    report.version !== (base ? base.version + (existing ? 0 : 1) : 0) ||
    report.submittedAt !==
      (existing ? base.submittedAt : next.attendance.clockOutAt)
  )
    throw Error("Unconfirmed work report.");
  return next;
}
export function reconciled(original, fresh, d) {
  if (!sameSession(original, fresh) || fresh.status !== "COMPLETED")
    return false;
  if (!requirement(original)) return true;
  const row = d?.report;
  return (
    d?.date === original.date &&
    row?.status === "SUBMITTED" &&
    row.reportDate === original.date &&
    fresh.workReport?.requiredForClockOut === true &&
    fresh.workReport.requirementSatisfied === true &&
    fresh.workReport.reportId === row.id &&
    fresh.workReport.version === row.version
  );
}
