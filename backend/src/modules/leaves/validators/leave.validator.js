import { ApiError } from "#src/utils/ApiError";
import { LEAVE_TYPES } from "#src/constants/leaveTypes";
import { LEAVE_DURATION_TYPES as durations } from "#src/constants/leaveStatus";
import { parseCalendarDate } from "#src/modules/attendance/utils/attendance.utils";

const fields = ["leaveType", "startDate", "endDate", "durationType", "reason"];

export function rejectQuery(req, res, next) {
  const errors = Object.keys(req.query).map((field) => ({
    field, message: "Unsupported query parameter.",
  }));
  if (errors.length) throw new ApiError(400, "Validation failed.", errors);
  next();
}

export function parseApplication(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Validation failed.", [{ field: "body", message: "Expected a JSON object." }]);
  }
  const errors = [];
  const invalid = (field, message) => errors.push({ field, message });
  for (const field of Object.keys(body)) {
    if (!fields.includes(field)) invalid(field, "Unsupported request field.");
  }
  const { leaveType, durationType } = body;
  if (!Object.values(LEAVE_TYPES).includes(leaveType)) invalid("leaveType", "Invalid leave type.");
  if (!Object.values(durations).includes(durationType)) invalid("durationType", "Invalid duration type.");
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5 || reason.length > 500) invalid("reason", "Expected 5 to 500 characters.");

  const dates = {};
  for (const field of ["startDate", "endDate"]) {
    try {
      dates[field] = parseCalendarDate(body[field]);
    } catch {
      invalid(field, "Expected a valid YYYY-MM-DD date.");
    }
  }
  if (dates.startDate && dates.endDate) {
    if (dates.startDate > dates.endDate) invalid("endDate", "End date precedes start date.");
    else if (durationType !== durations.FULL_DAY && +dates.startDate !== +dates.endDate) {
      invalid("endDate", "Half-day leave requires one date.");
    }
  }
  if (errors.length) throw new ApiError(400, "Validation failed.", errors);
  return { leaveType, durationType, reason, ...dates };
}

export function validateLeave(req, res, next) {
  if (!req.is("application/json")) throw new ApiError(415, "Content-Type must be application/json.");
  req.leaveOperationTime = new Date();
  req.validatedBody = parseApplication(req.body);
  next();
}
