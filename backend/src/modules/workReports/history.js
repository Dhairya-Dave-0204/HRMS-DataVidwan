import { ApiError } from "#src/utils/ApiError";
import { REPORT_POLICY, REPORT_SECTIONS } from "#src/config/workReport";

import { organizationTime } from "#src/modules/attendance/utils/attendance.utils";

import { Employee } from "#src/modules/employees/models/employee.model";
import { DailyWorkReport as Report } from "./models/dailyWorkReport.model.js";

import { currentDay, draftAvailability, serializeReport } from "./service.js";

const formats = {
  year: /^[1-9]\d{3}$/,
  month: /^(0?[1-9]|1[0-2])$/,
  status: /^(DRAFT|SUBMITTED)$/,
  page: /^[1-9]\d*$/,
  limit: /^[1-9]\d*$/,
};

export function historyQuery(query, now) {
  for (const [key, value] of Object.entries(query)) {
    if (
      !Object.hasOwn(formats, key) ||
      typeof value !== "string" ||
      !formats[key].test(value)
    )
      throw new ApiError(400, "Invalid work report query.");
  }
  const year = Number(query.year ?? currentDay(now).getUTCFullYear());
  const month = query.month ? Number(query.month) : null;
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 20);
  const offset = (page - 1) * limit;
  if (
    limit > 100 ||
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(offset)
  )
    throw new ApiError(400, "Invalid pagination.");
  return {
    year,
    month,
    status: query.status ?? null,
    page,
    limit,
    offset,
    reportDate: {
      $gte: new Date(Date.UTC(year, (month ?? 1) - 1, 1)),
      $lt: new Date(Date.UTC(year, month ?? 12, 1)),
    },
  };
}

function integrity() {
  throw new ApiError(500, "Invalid persisted work report.");
}
const instant = (value) => value instanceof Date && Number.isFinite(+value);
function summary(r) {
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

async function employeeFor(auth) {
  const employee = await Employee.findOne({ userId: auth.userId })
    .select("_id joiningDate")
    .lean();
  if (!employee) throw new ApiError(404, "Employee not found.");
  return employee;
}

export async function history(auth, query, now = new Date()) {
  const { year, month, status, page, limit, offset, reportDate } = historyQuery(
    query,
    now,
  );
  const employee = await employeeFor(auth);
  const filter = { employeeId: employee._id, reportDate };
  if (status) filter.status = status;
  const totalReports = await Report.countDocuments(filter);
  const rows =
    offset >= totalReports
      ? []
      : await Report.find(filter)
          .select(
            "_id reportDate status __v submittedAt createdAt updatedAt managerFeedback.reviewedAt",
          )
          .sort({ reportDate: -1 })
          .skip(offset)
          .limit(limit)
          .lean();
  return {
    year,
    month,
    status,
    timezone: REPORT_POLICY.timezone,
    reports: rows.map(summary),
    pagination: {
      page,
      limit,
      totalReports,
      totalPages: Math.ceil(totalReports / limit),
    },
    serverTime: now.toISOString(),
  };
}

export async function details(auth, id, now = new Date()) {
  const employee = await employeeFor(auth);
  const row = await Report.findOne({
    _id: id,
    employeeId: employee._id,
  }).lean();
  if (!row) throw new ApiError(404, "Report not found.");
  await validateStored(row);
  const today = currentDay(now);
  const availability = await draftAvailability(auth, employee, row, today);
  return {
    report: serializeReport(row),
    availability,
    today: today.toISOString().slice(0, 10),
    timezone: REPORT_POLICY.timezone,
    serverTime: now.toISOString(),
  };
}
