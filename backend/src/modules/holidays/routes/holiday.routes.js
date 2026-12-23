import { Router } from "express";

import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";

import { PERMISSIONS } from "#src/constants/permissions";

import { getHolidays } from "#src/modules/holidays/controllers/holiday.controller";

import { validateHolidayQuery } from "#src/modules/holidays/validators/holiday.validator";

const router = Router();

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  return next();
});

router.use(authenticate);

router.get(
  "/",
  authorize(PERMISSIONS.HOLIDAY_READ_ALL),
  validateHolidayQuery,
  getHolidays,
);

export default router;
