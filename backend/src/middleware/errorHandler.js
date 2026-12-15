import { ApiError } from "#src/utils/ApiError";
import { env } from "#src/config/environment";

/*
 * ===============================================
 * Error Normalization
 * ===============================================
 */

const normalizeError = (error) => {
  // Application errors are already standardized
  if (error instanceof ApiError) {
    return error;
  }

  /*
   * Request Parsing Errors
   */

  if (error.type === "entity.parse.failed") {
    return new ApiError(400, "Invalid JSON request body.");
  }

  if (error.type === "entity.too.large") {
    return new ApiError(413, "Request body is too large.");
  }

  if (error.type === "parameters.too.many") {
    return new ApiError(413, "Too many request parameters.");
  }

  /*
   * Mongoose Validation Errors
   */

  if (error.name === "ValidationError") {
    const errors = Object.values(error.errors || {}).map((fieldError) => ({
      field: fieldError.path,
      message: "Invalid or missing field value.",
    }));

    return new ApiError(400, "Data validation failed.", errors);
  }

  /*
   * Mongoose Cast Errors
   */

  if (error.name === "CastError") {
    return new ApiError(400, "Invalid resource identifier or field value.");
  }

  /*
   * Duplicate Key Errors
   */

  if (error.code === 11000) {
    return new ApiError(
      409,
      "A record with the provided details already exists.",
    );
  }

  /*
   * Database Availability Errors
   */

  const databaseErrors = [
    "MongooseServerSelectionError",
    "MongoServerSelectionError",
    "MongoNetworkError",
    "MongoNetworkTimeoutError",
    "MongoNotConnectedError",
    "MongoTopologyClosedError",
  ];

  if (databaseErrors.includes(error.name)) {
    return new ApiError(503, "Database service is temporarily unavailable.");
  }

  /*
   * JWT Authentication Errors
   */

  if (error.name === "TokenExpiredError") {
    return new ApiError(401, "Authentication token has expired.");
  }

  if (error.name === "JsonWebTokenError" || error.name === "NotBeforeError") {
    return new ApiError(401, "Invalid authentication token.");
  }

  /*
   * Other HTTP and Unexpected Errors
   */

  const statusCode = error.statusCode || error.status;

  if (Number.isInteger(statusCode) && statusCode >= 400 && statusCode < 500) {
    return new ApiError(
      statusCode,
      error.expose === true ? error.message : "Request could not be processed.",
    );
  }

  return new ApiError(500, "Internal server error.");
};

/*
 * ===============================================
 * Global Error Handler
 * ===============================================
 */

export const errorHandler = (error, req, res, next) => {
  // Delegate if a response has already started
  if (res.headersSent) {
    return next(error);
  }

  const normalizedError = normalizeError(error);

  let statusCode = normalizedError.statusCode;

  /*
   * Validate HTTP Status Code
   */

  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }

  /*
   * Error Logging
   */

  if (statusCode >= 500) {
    console.error(`[API Error] ${req.method} ${req.path}`, {
      statusCode,
      name: error.name,
      code: error.code,
    });

    if (env.NODE_ENV === "development") {
      console.error(error.stack);
    }
  }

  /*
   * Standardized Error Response
   */

  const response = {
    statusCode,
    data: null,
    message:
      statusCode >= 500
        ? statusCode === 503
          ? "Database service is temporarily unavailable."
          : "Internal server error."
        : normalizedError.message,
    success: false,
    errors: statusCode >= 500 ? [] : normalizedError.errors || [],
  };

  /*
   * Expose original stack trace only in development
   */

  if (env.NODE_ENV === "development") {
    response.stack = error.stack;
  }

  return res.status(statusCode).json(response);
};
