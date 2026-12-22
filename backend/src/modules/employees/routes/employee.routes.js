import { Router } from "express";

import { PERMISSIONS } from "#src/constants/permissions";

import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";

import {
  getMyProfile,
  updateMyProfile,
} from "#src/modules/employees/controllers/employee.controller";

import { validateProfileUpdate } from "#src/modules/employees/validators/employee.validator";

const router = Router();

/*
 * Prevent caching of employee profile responses.
 */

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");

  return next();
});

/*
 * All Employee module endpoints require authentication.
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

export default router;
