import { ApiError } from "#src/utils/ApiError";

import { LEAVE_CONFIG } from "#src/config/leave";
import { LEAVE_STATUS } from "#src/constants/leaveStatus";
import { LEAVE_TYPES } from "#src/constants/leaveTypes";
import { LEAVE_DURATION_TYPES as durations } from "#src/constants/leaveStatus";

import { organizationTime } from "#src/modules/attendance/utils/attendance.utils";
import { parseCalendarDate } from "#src/modules/attendance/utils/attendance.utils";

const fields = ["leaveType", "startDate", "endDate", "durationType", "reason"];

export function rejectQuery(req, res, next) {
  const errors = Object.keys(req.query).map((field) => ({
    field,
    message: "Unsupported query parameter.",
  }));
  if (errors.length) throw new ApiError(400, "Validation failed.", errors);
  next();
}

export function parseApplication(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Validation failed.", [
      { field: "body", message: "Expected a JSON object." },
    ]);
  }
  const errors = [];
  const invalid = (field, message) => errors.push({ field, message });
  for (const field of Object.keys(body)) {
    if (!fields.includes(field)) invalid(field, "Unsupported request field.");
  }
  const { leaveType, durationType } = body;
  if (!Object.values(LEAVE_TYPES).includes(leaveType))
    invalid("leaveType", "Invalid leave type.");
  if (!Object.values(durations).includes(durationType))
    invalid("durationType", "Invalid duration type.");
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5 || reason.length > 500)
    invalid("reason", "Expected 5 to 500 characters.");

  const dates = {};
  for (const field of ["startDate", "endDate"]) {
    try {
      dates[field] = parseCalendarDate(body[field]);
    } catch {
      invalid(field, "Expected a valid YYYY-MM-DD date.");
    }
  }
  if (dates.startDate && dates.endDate) {
    if (dates.startDate > dates.endDate)
      invalid("endDate", "End date precedes start date.");
    else if (
      durationType !== durations.FULL_DAY &&
      +dates.startDate !== +dates.endDate
    ) {
      invalid("endDate", "Half-day leave requires one date.");
    }
  }
  if (errors.length) throw new ApiError(400, "Validation failed.", errors);
  return { leaveType, durationType, reason, ...dates };
}

export function validateLeave(req, res, next) {
  if (!req.is("application/json"))
    throw new ApiError(415, "Content-Type must be application/json.");
  req.leaveOperationTime = new Date();
  req.validatedBody = parseApplication(req.body);
  next();
}

function invalidField(field) {
  throw new ApiError(400, "Validation failed.", [
    { field, message: "Invalid or unsupported value." },
  ]);
}

export function validateId(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{24}$/i.test(value))
    invalidField("id");
  return value;
}

export function validateRequestId(req, res, next) {
  validateId(req.params.id);
  next();
}

export function parseQuery(query, history, now = new Date()) {
  const allowed = history
    ? ["year", "status", "leaveType", "page", "limit"]
    : ["year"];
  for (const [key, value] of Object.entries(query)) {
    if (!allowed.includes(key) || typeof value !== "string" || !value)
      invalidField(key);
  }
  const {
    year = organizationTime(now, LEAVE_CONFIG.timezone).date.slice(0, 4),
    status,
    leaveType,
    page = "1",
    limit = "20",
  } = query;
  if (!/^[1-9][0-9]{3}$/.test(year)) invalidField("year");
  if (!history) return { year: Number(year) };
  if (status && !Object.values(LEAVE_STATUS).includes(status))
    invalidField("status");
  if (leaveType && !Object.values(LEAVE_TYPES).includes(leaveType))
    invalidField("leaveType");
  if (!/^[1-9][0-9]*$/.test(limit) || Number(limit) > 100)
    invalidField("limit");
  if (
    !/^[1-9][0-9]*$/.test(page) ||
    !Number.isSafeInteger(Number(page)) ||
    !Number.isSafeInteger((Number(page) - 1) * Number(limit))
  )
    invalidField("page");
  return {
    year: Number(year),
    status,
    leaveType,
    page: Number(page),
    limit: Number(limit),
  };
}

export const validateQuery = (history) => (req, res, next) => {
  req.leaveQuery = parseQuery(req.query, history);
  next();
};

export function validateCancellation(req, res, next) {
  const hasBody =
    Number(req.headers["content-length"]) > 0 ||
    req.headers["transfer-encoding"];
  if (hasBody && !req.is("application/json"))
    throw new ApiError(415, "Expected JSON.");
  if (
    hasBody &&
    (!req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length)
  )
    invalidField("body");
  next();
}
