import { ApiError } from "#src/utils/ApiError";

export function validateAttendanceRequest(req, res, next) {
  const errors = Object.keys(req.query).map((field) => ({
    field,
    message: "Unsupported query parameter.",
  }));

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
  return next();
}
