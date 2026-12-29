import { Router, json } from "express";
import { PERMISSIONS } from "#src/constants/permissions";

import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";

import {
  validateLeave,
  rejectQuery,
  validateRequestId,
  validateQuery,
  validateCancellation,
} from "#src/modules/leaves/validators/leave.validator";

import {
  types,
  preview,
  apply,
  balances,
  history,
  details,
  cancel,
} from "#src/modules/leaves/controllers/leave.controller";

const router = Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.use(authenticate);

const application = [
  authorize(PERMISSIONS.LEAVE_CREATE_OWN),
  rejectQuery,
  json({ limit: "16kb", strict: false }),
  validateLeave,
];

router.get("/types", authorize(PERMISSIONS.LEAVE_READ_OWN), rejectQuery, types);
router.post("/preview", application, preview);
router.post("/", application, apply);

const read = authorize(PERMISSIONS.LEAVE_READ_OWN);
router.get("/balances", read, validateQuery(false), balances);
router.get("/", read, validateQuery(true), history);
router.get("/:id", read, validateRequestId, rejectQuery, details);
router.patch(
  "/:id/cancel",
  authorize(PERMISSIONS.LEAVE_CANCEL_OWN),
  validateRequestId,
  rejectQuery,
  json({ limit: "16kb", strict: false }),
  validateCancellation,
  cancel,
);

export default router;
