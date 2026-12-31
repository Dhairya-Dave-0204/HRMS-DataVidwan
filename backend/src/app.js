import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";

import { env } from "#src/config/environment";
import { isDBConnected } from "#src/config/database";

import { ApiError } from "#src/utils/ApiError";
import { ApiResponse } from "#src/utils/ApiResponse";

import { notFound } from "#src/middleware/notFound";
import { errorHandler } from "#src/middleware/errorHandler";

const app = express();

/*
 * ===============================================
 * Application Configuration
 * ===============================================
 */

app.disable("x-powered-by");

/*
 * ===============================================
 * Security Middleware
 * ===============================================
 */

app.use(helmet());

/*
 * ===============================================
 * CORS Configuration
 * ===============================================
 */

const allowedOrigins = new Set(
  (env.CLIENT_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

if (allowedOrigins.size === 0) {
  throw new Error("CLIENT_URL is missing in environment variables.");
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow Postman and server-to-server requests
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      return callback(new ApiError(403, "Origin not allowed by CORS."));
    },

    credentials: true,

    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

    allowedHeaders: ["Content-Type", "Authorization"],

    maxAge: 600,
  }),
);

/*
 * ===============================================
 * Request Parsing Middleware
 * ===============================================
 */

const bodyParsers = [
  express.json({ limit: "16kb" }),
  express.urlencoded({
    extended: true,
    limit: "16kb",
    parameterLimit: 100,
  }),
];

app.use(cookieParser());

/*
 * ===============================================
 * Root Endpoint
 * ===============================================
 */

app.get("/", (req, res) => {
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        application: "HRMS DataVidwan",
        version: "1.0.0",
      },
      "Welcome to HRMS API.",
    ),
  );
});

/*
 * ===============================================
 * Liveness Health Check
 * ===============================================
 */

app.get("/api/health/live", (req, res) => {
  res.set("Cache-Control", "no-store");

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        status: "alive",
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      "HRMS API is running.",
    ),
  );
});

/*
 * ===============================================
 * Readiness Health Check
 * ===============================================
 */

app.get(["/api/health", "/api/health/ready"], (req, res, next) => {
  res.set("Cache-Control", "no-store");

  if (!isDBConnected()) {
    return next(
      new ApiError(503, "Database service is temporarily unavailable."),
    );
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        status: "ready",
        services: {
          api: "running",
          database: "connected",
        },
        timestamp: new Date().toISOString(),
      },
      "All services are operational.",
    ),
  );
});

/*
 * ===============================================
 * API Routes
 * ===============================================
 */

import authRouter from "#src/modules/auth/routes/auth.routes";
import employeeRouter from "#src/modules/employees/routes/employee.routes";
import holidayRoutes from "#src/modules/holidays/routes/holiday.routes";
import attendanceRoutes from "#src/modules/attendance/routes/attendance.routes";
import workReportRouter from "#src/modules/workReports/routes";
import leaveRouter from "#src/modules/leaves/routes/leave.routes";

app.use("/api/v1/auth", bodyParsers, authRouter);
app.use("/api/v1/employees", bodyParsers, employeeRouter);
app.use("/api/v1/holidays", bodyParsers, holidayRoutes);
// These routers authorize requests before parsing JSON.
app.use("/api/v1/attendance", attendanceRoutes);
app.use("/api/v1/work-reports", workReportRouter);
app.use("/api/v1/leaves", leaveRouter);

// app.use("/api/v1/users", userRouter);

/*
 * ===============================================
 * 404 Handler
 * ===============================================
 */

app.use(notFound);

/*
 * ===============================================
 * Global Error Handler
 * ===============================================
 */

app.use(errorHandler);

export default app;
