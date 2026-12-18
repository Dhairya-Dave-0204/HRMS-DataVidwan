import { Router } from "express";

import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";

import { PERMISSIONS } from "#src/constants/permissions";
import { ApiResponse } from "#src/utils/ApiResponse";

const router = Router();

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

/*
 * Test authentication independently.
 */

router.get("/authenticated", authenticate, (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.auth, "Authentication successful."));
});

/*
 * Test a valid Employee permission.
 */

router.get(
  "/employee-access",
  authenticate,
  authorize(PERMISSIONS.DASHBOARD_READ_OWN),
  (req, res) => {
    return res.status(200).json(
      new ApiResponse(
        200,
        {
          userId: req.auth.userId,
          permission: PERMISSIONS.DASHBOARD_READ_OWN,
        },
        "Employee access granted.",
      ),
    );
  },
);

/*
 * Test multiple required permissions.
 */

router.get(
  "/multiple-permissions",
  authenticate,
  authorize(PERMISSIONS.PROFILE_READ_OWN, PERMISSIONS.PROFILE_UPDATE_OWN),
  (req, res) => {
    return res.status(200).json(
      new ApiResponse(
        200,
        {
          userId: req.auth.userId,
        },
        "All required permissions granted.",
      ),
    );
  },
);

export default router;
