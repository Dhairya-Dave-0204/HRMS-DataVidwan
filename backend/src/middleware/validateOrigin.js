import { env } from "#src/config/environment";
import { ApiError } from "#src/utils/ApiError";

const allowedOrigins = new Set(
  (env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

export const validateOrigin = (req, res, next) => {
  const origin = req.get("origin");

  // Allow local development tools such as Postman.

  if (!origin && env.NODE_ENV === "development") {
    return next();
  }

  // Require a trusted browser origin.

  if (!origin || !allowedOrigins.has(origin)) {
    throw new ApiError(403, "Request origin is not allowed.");
  }

  return next();
};
