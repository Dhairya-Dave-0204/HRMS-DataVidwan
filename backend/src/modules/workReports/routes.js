import { Router } from "express";
import { parseReportJson } from "#src/middleware/reportJson";
import { authenticate } from "#src/middleware/authenticate";
import { authorize } from "#src/middleware/authorize";
import { PERMISSIONS as p } from "#src/constants/permissions";
import { ApiError } from "#src/utils/ApiError";
import { ApiResponse } from "#src/utils/ApiResponse";
import {
  rejectQuery,
  validateRequestId,
} from "#src/modules/leaves/validators/leave.validator";
import { parseInput } from "#src/modules/workReports/validation";
import { todayReport, mutateReport } from "#src/modules/workReports/service";

import { history, details } from "./history.js";

const router = Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
}, authenticate);
router.get(
  "/today",
  authorize(p.WORK_REPORT_READ_OWN),
  rejectQuery,
  rejectBody,
  async (req, res) => {
    res.json(
      new ApiResponse(
        200,
        await todayReport(req.auth),
        "Today's work report retrieved successfully.",
      ),
    );
  },
);
function rejectBody(req, res, next) {
  if (
    req.headers["transfer-encoding"] ||
    Number(req.headers["content-length"]) > 0
  )
    throw new ApiError(400, "Unexpected request body.");
  next();
}

const readOwn = authorize(p.WORK_REPORT_READ_OWN);
router.get("/", readOwn, rejectBody, async (req, res) => {
  res.json(
    new ApiResponse(
      200,
      await history(req.auth, req.query),
      "Work report history retrieved successfully.",
    ),
  );
});
router.get(
  "/:id",
  readOwn,
  rejectQuery,
  rejectBody,
  validateRequestId,
  async (req, res) => {
    res.json(
      new ApiResponse(
        200,
        await details(req.auth, req.params.id),
        "Work report retrieved successfully.",
      ),
    );
  },
);

for (const [method, path, action, permission, message] of [
  [
    "post",
    "/",
    "create",
    p.WORK_REPORT_CREATE_OWN,
    "Work report draft created successfully.",
  ],
  [
    "patch",
    "/:id",
    "update",
    p.WORK_REPORT_UPDATE_OWN,
    "Work report draft updated successfully.",
  ],
  [
    "post",
    "/:id/submit",
    "submit",
    p.WORK_REPORT_SUBMIT_OWN,
    "Work report submitted successfully.",
  ],
]) {
  router[method](
    path,
    authorize(permission),
    rejectQuery,
    ...(action === "create" ? [] : [validateRequestId]),
    (req, res, next) => {
      if (!req.is("application/json"))
        throw new ApiError(415, "Expected application/json.");
      next();
    },
    parseReportJson,
    async (req, res) => {
      const input = parseInput(action, req.body);
      const result = await mutateReport(
        action,
        req.auth.userId,
        req.params.id,
        input,
      );
      const status = action === "create" ? 201 : 200;
      res.status(status).json(new ApiResponse(status, result, message));
    },
  );
}
export default router;
