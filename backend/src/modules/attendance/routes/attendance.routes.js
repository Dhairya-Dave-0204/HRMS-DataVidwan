import { Router, json } from "express";

import { PERMISSIONS } from "#src/constants/permissions";

import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";

import { validateAttendanceRequest } from "#src/modules/attendance/validators/attendance.validator";

import {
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

const validate = [
  json({ limit: "16kb", strict: false }),
  validateAttendanceRequest,
];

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
  validate,
  clockOut,
);

export default router;
