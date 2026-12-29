import { Router, json } from "express";
import { PERMISSIONS } from "#src/constants/permissions";
import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";
import { validateLeave, rejectQuery } from "#src/modules/leaves/validators/leave.validator";
import { types, preview, apply } from "#src/modules/leaves/controllers/leave.controller";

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

export default router;
