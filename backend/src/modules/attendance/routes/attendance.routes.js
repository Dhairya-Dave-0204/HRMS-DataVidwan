import { Router, json } from "express";
import { parseReportJson } from "#src/middleware/reportJson";

import { PERMISSIONS } from "#src/constants/permissions";

import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";

import {
  validateAttendanceRequest,
  validateClockOut,
  validateAttendanceHistoryQuery,
} from "#src/modules/attendance/validators/attendance.validator";

import {
  getAttendanceHistory,
  getTodayAttendance,
  clockIn,
  clockOut,
} from "#src/modules/attendance/controllers/attendance.controller";

const router = Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.use(authenticate);

const parseJson = json({ limit: "16kb", strict: false });
const validate = [parseJson, validateAttendanceRequest];

router.get(
  "/history",
  authorize(PERMISSIONS.ATTENDANCE_READ_OWN),
  parseJson,
  validateAttendanceHistoryQuery,
  getAttendanceHistory,
);
router.get(
  "/today",
  authorize(PERMISSIONS.ATTENDANCE_READ_OWN),
  validate,
  getTodayAttendance,
);
router.post(
  "/clock-in",
  authorize(PERMISSIONS.ATTENDANCE_CREATE_OWN),
  validate,
  clockIn,
);
router.post(
  "/clock-out",
  authorize(PERMISSIONS.ATTENDANCE_CREATE_OWN),
  parseReportJson,
  validateClockOut,
  clockOut,
);

export default router;
