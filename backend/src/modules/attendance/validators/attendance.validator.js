import { ApiError } from "#src/utils/ApiError";

import { parseClockOutReport } from "#src/modules/workReports/validation";

export function validateClockOut(req, res, next) {
  if (
    req.body &&
    Object.getPrototypeOf(req.body) === Object.prototype &&
    Object.keys(req.body).length === 1 &&
    Object.hasOwn(req.body, "workReport")
  ) {
    if (!req.is("application/json"))
      throw new ApiError(415, "Content-Type must be application/json.");
    if (Object.keys(req.query).length)
      throw new ApiError(400, "Unexpected query.");
    req.finalReport = parseClockOutReport(req.body.workReport);
    return next();
  }
  return validateAttendanceRequest(req, res, next);
}

export function validateAttendanceRequest(req, res, next) {
  const errors = Object.keys(req.query).map((field) => ({
    field,
    message: "Unsupported query parameter.",
  }));

  validateBody(req, errors);
  return next();
}

function validateBody(req, errors) {
  const hasBody =
    Number(req.get("content-length")) > 0 || req.get("transfer-encoding");
  if (hasBody && !req.is("application/json")) {
    throw new ApiError(415, "Content-Type must be application/json.");
  }
  if (req.body !== undefined) {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      errors.push({ field: "body", message: "Expected an empty JSON object." });
    } else {
      for (const field of Object.keys(req.body)) {
        errors.push({ field, message: "Unsupported request field." });
      }
    }
  }
  if (errors.length) throw new ApiError(400, "Validation failed.", errors);
}

export function validateAttendanceHistoryQuery(req, res, next) {
  const errors = [];
  const query = {};
  for (const [field, value] of Object.entries(req.query)) {
    if (field !== "year" && field !== "month") {
      errors.push({ field, message: "Unsupported query parameter." });
      continue;
    }
    const pattern = field === "year" ? /^[1-9]\d{3}$/ : /^(0?[1-9]|1[0-2])$/;
    if (typeof value !== "string" || !pattern.test(value)) {
      errors.push({
        field,
        message:
          field === "year"
            ? "Year must be a four-digit integer between 1000 and 9999."
            : "Month must be an integer between 1 and 12.",
      });
    } else {
      query[field] = Number(value);
    }
  }
  validateBody(req, errors);
  req.validatedQuery = query;
  return next();
}
