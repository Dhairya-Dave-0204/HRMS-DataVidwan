import { ApiError } from "#src/utils/ApiError";
import { PERMISSIONS as p } from "#src/constants/permissions";
import { REPORT_SECTIONS, reportingEligibility } from "#src/config/workReport";
import { DailyWorkReport as Report } from "./models/dailyWorkReport.model.js";
import { storageReady } from "./storage.js";
import { validateStored } from "./integrity.js";

function fail(code, status = 409) {
  throw new ApiError(status, code, [{ code }]);
}

const read = p.WORK_REPORT_READ_OWN;
const submit = p.WORK_REPORT_SUBMIT_OWN;

function requireAccess(permissions, ...needed) {
  if (!needed.every((key) => permissions.includes(key)))
    fail("DWR_CLOCK_OUT_PERMISSIONS_REQUIRED", 403);
}

async function requireStorage() {
  if (!(await storageReady())) fail("DWR_STORAGE_NOT_READY", 503);
}

export async function requirementAtClockIn(
  employee,
  date,
  permissions,
  policy,
) {
  if (!policy || policy.DWR_REQUIRE_ON_CLOCK_OUT === false) return false;
  if (policy.DWR_REQUIRE_ON_CLOCK_OUT !== true)
    fail("DWR_CLOCK_OUT_CONFIGURATION_INVALID");
  if (
    !(employee.joiningDate instanceof Date) ||
    !(policy.DWR_ROLLOUT_DATE instanceof Date)
  )
    fail("DWR_CLOCK_OUT_CONFIGURATION_INVALID");
  const { start } = reportingEligibility(
    employee.joiningDate,
    policy.DWR_ROLLOUT_DATE,
  );
  if (!start || !Number.isFinite(+start))
    fail("DWR_CLOCK_OUT_CONFIGURATION_INVALID");
  if (date < start) return false;
  requireAccess(
    permissions,
    read,
    p.WORK_REPORT_CREATE_OWN,
    p.WORK_REPORT_UPDATE_OWN,
    submit,
  );
  await requireStorage();
  return true;
}

function identity(record) {
  return { employeeId: record.employeeId, reportDate: record.date };
}

function brief(row) {
  return {
    id: String(row._id),
    reportDate: row.reportDate.toISOString().slice(0, 10),
    status: row.status,
    version: row.__v,
    submittedAt: row.submittedAt.toISOString(),
  };
}

export async function reportingState(record, permissions) {
  if (
    record?.requiresWorkReport === false ||
    record?.requiresWorkReport === undefined
  ) {
    return {
      requiredForClockOut: false,
      status: "NOT_REQUIRED",
      ...(record?.clockOutAt
        ? { operation: "NOT_REQUIRED", report: null }
        : {}),
      reportId: null,
      version: null,
      requirementSatisfied: false,
    };
  }
  const unavailable = {
    requiredForClockOut: true,
    status: "UNAVAILABLE",
    reportId: null,
    version: null,
    requirementSatisfied: false,
  };
  if (record.requiresWorkReport !== true || !permissions.includes(read))
    return unavailable;
  try {
    if (!(await storageReady())) return unavailable;
    const row = await Report.findOne(identity(record)).lean();
    if (row) {
      if (
        !row.employeeId.equals(record.employeeId) ||
        +row.reportDate !== +record.date
      )
        return unavailable;
      await validateStored(row);
    }
    if (
      row?.status !== "SUBMITTED" &&
      ![
        submit,
        row ? p.WORK_REPORT_UPDATE_OWN : p.WORK_REPORT_CREATE_OWN,
      ].every((key) => permissions.includes(key))
    )
      return unavailable;
    return {
      requiredForClockOut: true,
      status: row?.status ?? "NOT_STARTED",
      reportId: row ? String(row._id) : null,
      version: row?.__v ?? null,
      requirementSatisfied: row?.status === "SUBMITTED",
    };
  } catch {
    return unavailable;
  }
}

// Only Attendance calls this after coordinating and checking the current open session.
// The caller owns the transaction and must abort on every failure.
export async function finalizeForClockOut(
  record,
  permissions,
  input,
  now,
  session,
) {
  if (!session?.inTransaction() || record.clockOutAt != null)
    fail("DWR_CLOCK_OUT_STATE_CONFLICT");
  if (!record.requiresWorkReport) {
    if (input) fail("DWR_CLOCK_OUT_STATE_CONFLICT");
    return {
      requiredForClockOut: false,
      requirementSatisfied: false,
      operation: "NOT_REQUIRED",
      report: null,
      status: "NOT_REQUIRED",
      reportId: null,
      version: null,
    };
  }
  requireAccess(permissions, read);
  await requireStorage();
  const scope = identity(record);
  const row = await Report.findOne(scope).session(session).lean();
  if (input?.reportId && (!row || !row._id.equals(input.reportId)))
    fail("DWR_REPORT_NOT_FOUND", 404);
  if (row) {
    await validateStored(row);
    if (
      !row.employeeId.equals(scope.employeeId) ||
      +row.reportDate !== +scope.reportDate
    )
      fail("Invalid stored work report scope.", 500);
    if (input && input.reportId === null) fail("DWR_ALREADY_EXISTS");
    if (input && input.expectedVersion !== row.__v)
      fail("DWR_VERSION_CONFLICT");
    if (row.status === "SUBMITTED") {
      if (input?.sections) fail("DWR_ALREADY_SUBMITTED");
      return {
        requiredForClockOut: true,
        requirementSatisfied: true,
        operation: "ALREADY_SUBMITTED",
        report: brief(row),
      };
    }
  }
  if (!input) fail("DWR_REQUIRED_FOR_CLOCK_OUT");
  if (!input.sections) fail("DWR_CLOCK_OUT_STATE_CONFLICT");
  requireAccess(
    permissions,
    submit,
    row ? p.WORK_REPORT_UPDATE_OWN : p.WORK_REPORT_CREATE_OWN,
  );
  if (row?.__v >= Number.MAX_SAFE_INTEGER) fail("DWR_VERSION_CONFLICT");
  const changes = { ...input.sections, status: "SUBMITTED", submittedAt: now };
  const candidate = row ? Report.hydrate(row) : new Report(scope);
  candidate.set(changes);
  candidate.$session(session);
  await candidate.validate();
  let saved;
  if (row) {
    saved = await Report.findOneAndUpdate(
      { ...scope, _id: row._id, status: "DRAFT", __v: input.expectedVersion },
      { $set: changes, $inc: { __v: 1 } },
      { session, runValidators: true, returnDocument: "after" },
    ).lean();
    if (!saved) fail("DWR_VERSION_CONFLICT");
  } else {
    try {
      await candidate.save({ session });
      saved = candidate.toObject();
    } catch (error) {
      if (
        error.code === 11000 &&
        error.keyPattern?.employeeId === 1 &&
        error.keyPattern?.reportDate === -1 &&
        Object.keys(error.keyPattern).length === 2
      )
        fail("DWR_ALREADY_EXISTS");
      throw error;
    }
  }
  await validateStored(saved);
  if (
    !saved.employeeId.equals(scope.employeeId) ||
    +saved.reportDate !== +scope.reportDate ||
    !saved._id.equals(candidate._id) ||
    saved.status !== "SUBMITTED" ||
    +saved.submittedAt !== +now ||
    saved.__v !== (row ? row.__v + 1 : 0) ||
    saved.managerFeedback ||
    (row && +saved.createdAt !== +row.createdAt) ||
    REPORT_SECTIONS.some((key) => saved[key] !== changes[key])
  )
    fail("Invalid persisted work report.", 500);
  return {
    requiredForClockOut: true,
    requirementSatisfied: true,
    operation: row ? "FINALIZED_DRAFT" : "CREATED_AND_SUBMITTED",
    report: brief(saved),
  };
}
