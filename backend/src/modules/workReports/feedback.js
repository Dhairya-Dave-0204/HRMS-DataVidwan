import mongoose from "mongoose";
import { ApiError } from "#src/utils/ApiError";
import { ACCOUNT_STATUS } from "#src/constants/accountStatus";
import { REPORT_SECTIONS } from "#src/config/workReport";

import { User } from "#src/modules/users/models/user.model";

import {
  leaveTransaction,
  resolveEmployee,
} from "#src/modules/leaves/services/leaveTransaction";

import { DailyWorkReport as Report } from "./models/dailyWorkReport.model.js";

import { storageReady } from "./storage.js";
import { serializeReport } from "./service.js";
import { validateStored } from "./integrity.js";

function reject(code, status = 409) {
  throw new ApiError(status, code, [{ code }]);
}

// Internal only. The caller must authorize the reviewer's scope before calling.
// A caller supplying a transaction must already have checked readiness and acquired
// employee coordination for the same employee within that transaction.
export async function recordInitialManagerFeedback({
  reportId,
  employeeId,
  reviewerUserId,
  remarks,
  session,
}) {
  if (
    ![reportId, employeeId, reviewerUserId].every((value) =>
      mongoose.isObjectIdOrHexString(value),
    ) ||
    typeof remarks !== "string" ||
    !remarks.trim() ||
    remarks.trim().length > 500
  )
    reject("DWR_INVALID_FEEDBACK", 400);
  const reviewedAt = new Date();
  if (!(await storageReady())) reject("DWR_STORAGE_NOT_READY", 503);
  const persist = async (tx) => {
    const scope = { _id: reportId, employeeId };
    const row = await Report.findOne(scope).session(tx).lean();
    if (!row) throw new ApiError(404, "Report not found.");
    const reviewer = await User.exists({
      _id: reviewerUserId,
      status: ACCOUNT_STATUS.ACTIVE,
    }).session(tx);
    if (!reviewer) reject("DWR_REVIEWER_NOT_FOUND", 404);
    await validateStored(row);
    if (row.status !== "SUBMITTED")
      reject("DWR_FEEDBACK_REQUIRES_SUBMITTED_REPORT");
    if (row.managerFeedback) reject("DWR_FEEDBACK_ALREADY_EXISTS");
    if (row.__v >= Number.MAX_SAFE_INTEGER) reject("DWR_VERSION_CONFLICT");
    if (reviewedAt < row.submittedAt) reject("DWR_INVALID_FEEDBACK", 400);

    const candidate = Report.hydrate(row);
    candidate.managerFeedback = {
      remarks: remarks.trim(),
      reviewedBy: reviewerUserId,
      reviewedAt,
    };
    await candidate.validate();
    const updated = await Report.findOneAndUpdate(
      { ...scope, status: "SUBMITTED", __v: row.__v, managerFeedback: null },
      {
        $set: { managerFeedback: candidate.managerFeedback.toObject() },
        $inc: { __v: 1 },
      },
      { session: tx, runValidators: true, returnDocument: "after" },
    ).lean();
    if (!updated) reject("DWR_VERSION_CONFLICT");
    await validateStored(updated);
    if (
      updated.__v !== row.__v + 1 ||
      updated.status !== row.status ||
      !updated._id.equals(row._id) ||
      !updated.employeeId.equals(row.employeeId) ||
      ["reportDate", "createdAt", "submittedAt"].some(
        (key) => +updated[key] !== +row[key],
      ) ||
      REPORT_SECTIONS.some((key) => updated[key] !== row[key]) ||
      updated.managerFeedback?.remarks !== remarks.trim() ||
      !updated.managerFeedback.reviewedBy.equals(reviewerUserId) ||
      +updated.managerFeedback.reviewedAt !== +reviewedAt
    )
      reject("Invalid persisted feedback.", 500);
    return { report: serializeReport(updated) };
  };
  if (session) {
    if (!session.inTransaction()) reject("DWR_TRANSACTION_REQUIRED", 503);
    return persist(session);
  }
  return leaveTransaction(async (tx) => {
    await resolveEmployee({ _id: employeeId }, tx);
    return persist(tx);
  });
}
