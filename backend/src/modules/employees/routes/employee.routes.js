import { Router } from "express";

import { PERMISSIONS } from "#src/constants/permissions";

import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";

import {
  getMyProfile,
  updateMyProfile,
  getDirectory,
  getDirectoryEmployee,
} from "#src/modules/employees/controllers/employee.controller";

import {
  validateProfileUpdate,
  validateDirectoryQuery,
  validateDirectoryEmployeeId,
} from "#src/modules/employees/validators/employee.validator";

const router = Router();

/*
 * Prevent caching of Employee module responses.
 */

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");

  return next();
});

/*
 * All Employee endpoints require authentication.
 */

router.use(authenticate);

/*
 * Own employee profile.
 */

router.get("/me", authorize(PERMISSIONS.PROFILE_READ_OWN), getMyProfile);

router.patch(
  "/me",
  authorize(PERMISSIONS.PROFILE_UPDATE_OWN),
  validateProfileUpdate,
  updateMyProfile,
);

/*
 * Employee directory.
 */

router.get(
  "/directory",
  authorize(PERMISSIONS.DIRECTORY_READ_ALL),
  validateDirectoryQuery,
  getDirectory,
);

router.get(
  "/directory/:id",
  authorize(PERMISSIONS.DIRECTORY_READ_ALL),
  validateDirectoryEmployeeId,
  getDirectoryEmployee,
);

export default router;
