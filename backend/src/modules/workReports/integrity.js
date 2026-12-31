import { ApiError } from "#src/utils/ApiError";
import { REPORT_POLICY, REPORT_SECTIONS } from "#src/config/workReport";
import { organizationTime } from "#src/modules/attendance/utils/attendance.utils";
import { DailyWorkReport as Report } from "./models/dailyWorkReport.model.js";

function integrity() {
  throw new ApiError(500, "Invalid persisted work report.");
}
const instant = (value) => value instanceof Date && Number.isFinite(+value);
export function summary(r) {
  const submitted = r.status === "SUBMITTED";
  if (
    !/^[a-f0-9]{24}$/i.test(String(r._id)) ||
    !(r.reportDate instanceof Date) ||
    !Number.isFinite(+r.reportDate) ||
    +r.reportDate % 86400000 ||
    r.reportDate.getUTCFullYear() < 1000 ||
    r.reportDate.getUTCFullYear() > 9999 ||
    !Number.isSafeInteger(r.__v) ||
    r.__v < 0 ||
    !instant(r.createdAt) ||
    !instant(r.updatedAt) ||
    (submitted
      ? !instant(r.submittedAt) ||
        organizationTime(r.submittedAt, REPORT_POLICY.timezone).date <
          r.reportDate.toISOString().slice(0, 10)
      : r.status !== "DRAFT" || r.submittedAt != null) ||
    (r.managerFeedback != null &&
      (!submitted ||
        !instant(r.managerFeedback.reviewedAt) ||
        r.managerFeedback.reviewedAt < r.submittedAt))
  )
    integrity();
  return {
    id: String(r._id),
    reportDate: r.reportDate.toISOString().slice(0, 10),
    status: r.status,
    version: r.__v,
    submittedAt: r.submittedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    hasManagerFeedback: r.managerFeedback != null,
  };
}

export async function validateStored(row) {
  summary(row);
  if (
    REPORT_SECTIONS.some((key) => typeof row[key] !== "string") ||
    (row.managerFeedback && typeof row.managerFeedback.remarks !== "string")
  )
    integrity();
  try {
    await Report.hydrate(row).validate();
  } catch {
    integrity();
  }
}
