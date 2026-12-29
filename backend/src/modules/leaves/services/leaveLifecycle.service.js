import { isDeepStrictEqual } from "node:util";
import mongoose from "mongoose";
import { ApiError } from "#src/utils/ApiError";
import { LEAVE_STATUS as status } from "#src/constants/leaveStatus";
import { ACCOUNT_STATUS } from "#src/constants/accountStatus";

import { User } from "#src/modules/users/models/user.model";

import { isCanonicalDate } from "#src/modules/attendance/utils/attendance.utils";

import { getHolidaysByDateRange } from "#src/modules/holidays/services/holiday.service";

import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { validateId } from "#src/modules/leaves/validators/leave.validator";
import { calculateCharges } from "#src/modules/leaves/utils/leaveCalculation";

import {
  leaveTransaction,
  resolveEmployee,
} from "#src/modules/leaves/services/leaveTransaction";

import { checkSlots } from "#src/modules/leaves/services/leave.service";
import { publicRequest } from "#src/modules/leaves/services/leaveHistory.service";

import {
  consumeReservedLeaveUnits,
  publicBalance,
  readBalance,
  releaseReservedLeaveUnits,
} from "#src/modules/leaves/services/leaveBalance.service";

function conflict(code, message) {
  throw new ApiError(409, message, [{ code, message }]);
}

function identifier(value) {
  return value instanceof mongoose.Types.ObjectId
    ? value
    : new mongoose.Types.ObjectId(validateId(value));
}

async function checkApproval(employee, row, session) {
  const start = employee.leaveStartDate;
  if (start == null)
    conflict("LEAVE_NOT_CONFIGURED", "Leave eligibility is not configured.");
  if (!isCanonicalDate(start))
    throw new ApiError(500, "Invalid stored eligibility.");
  if (start > row.startDate)
    conflict(
      "LEAVE_ELIGIBILITY_NOT_STARTED",
      "Leave starts before eligibility.",
    );

  const end = new Date(row.endDate);
  end.setUTCDate(end.getUTCDate() + 1);
  const holidays = await getHolidaysByDateRange(row.startDate, end, session);
  const current = calculateCharges(
    row,
    holidays,
    row.policySnapshot.maxRequestCalendarDays,
  );
  if (
    current.totalUnits !== row.totalUnits ||
    !isDeepStrictEqual(current.chargeableDates, row.chargeableDates)
  ) {
    conflict(
      "LEAVE_CALENDAR_CHANGED",
      "The leave calendar changed. Review the requested dates.",
    );
  }
  const conflicts = await checkSlots(
    employee._id,
    row,
    row.chargeableDates,
    session,
    row._id,
  );
  if (conflicts.length)
    throw new ApiError(409, conflicts[0].message, conflicts);
}

async function reviewOwner(requestId, reviewer, session) {
  // This first read only locates the coordination document.
  const target = await LeaveRequest.findById(requestId)
    .select("employeeId")
    .session(session)
    .lean();
  if (!target) throw new ApiError(404, "Leave request not found.");
  if (!target.employeeId) throw new ApiError(500, "Invalid leave owner.");
  const employee = await resolveEmployee({ _id: target.employeeId }, session);
  if (!employee.userId) throw new ApiError(500, "Missing owner identity.");
  if (reviewer.equals(employee.userId))
    conflict("SELF_REVIEW_NOT_ALLOWED", "Cannot review your own leave.");
  const active = await User.exists({
    _id: reviewer,
    status: ACCOUNT_STATUS.ACTIVE,
  }).session(session);
  if (!active) throw new ApiError(403, "Active reviewer required.");
  return employee;
}

async function validateState(row, session) {
  if (
    ![row.createdAt, row.updatedAt].every(
      (value) => value instanceof Date && Number.isFinite(+value),
    )
  ) {
    throw new ApiError(500, "Invalid leave timestamps.");
  }
  const doc = new LeaveRequest(row);
  doc.$session(session);
  await doc.validate();
  // Reject malformed persisted values that model setters or defaults would silently repair.
  if (!isDeepStrictEqual(doc.toObject(), row))
    throw new ApiError(500, "Invalid stored leave request.");
}

async function transition(requestId, actor, next, remarks = null) {
  const _id = identifier(requestId);
  const userId = identifier(actor);
  const now = new Date();
  const cancelling = next === status.CANCELLED;
  const approving = next === status.APPROVED;
  return leaveTransaction(async (session) => {
    const employee = cancelling
      ? await resolveEmployee({ userId }, session)
      : await reviewOwner(_id, userId, session);
    const employeeId = employee._id;
    const row = await LeaveRequest.findOne({ _id, employeeId })
      .session(session)
      .lean();
    if (!row) throw new ApiError(404, "Leave request not found.");
    await validateState(row, session);
    if (row.status !== status.PENDING) {
      conflict(
        "LEAVE_REQUEST_NOT_PENDING",
        "Leave request is no longer pending.",
      );
    }
    const { leaveType, year, totalUnits } = row;
    const identity = { employeeId, leaveType, year };
    const paid = row.policySnapshot.isPaid;
    const before = paid ? await readBalance(identity, session) : null;
    if (paid && (!before || before.reservedUnits < totalUnits)) {
      throw new ApiError(500, "Missing leave reservation.");
    }
    if (approving) await checkApproval(employee, row, session);
    const metadata = cancelling
      ? { cancelledBy: userId, cancelledAt: now }
      : { reviewedBy: userId, reviewedAt: now, reviewRemarks: remarks };
    const changes = { status: next, updatedAt: now, ...metadata };
    const proposed = { ...row, ...changes };
    await validateState(proposed, session);

    const settle = approving
      ? consumeReservedLeaveUnits
      : releaseReservedLeaveUnits;
    const balance = paid
      ? await settle(identity, before, totalUnits, session)
      : null;
    const saved = await LeaveRequest.findOneAndUpdate(
      { _id, employeeId, status: status.PENDING, year, leaveType, totalUnits },
      { $set: changes },
      { session, returnDocument: "after", timestamps: false },
    ).lean();
    if (!saved)
      conflict("LEAVE_REQUEST_NOT_PENDING", "Pending leave request changed.");
    if (!isDeepStrictEqual(saved, proposed))
      throw new ApiError(500, "Leave transition verification failed.");
    return {
      request: publicRequest(saved),
      balance: balance ? { leaveType, year, ...publicBalance(balance) } : null,
    };
  });
}

export async function cancelLeaveRequest(userId, requestId) {
  return transition(requestId, userId, status.CANCELLED);
}

function remarks(value, required) {
  if (value == null && !required) return null;
  if (
    typeof value !== "string" ||
    value.trim().length > 500 ||
    (required && value.trim().length < 5)
  ) {
    throw new ApiError(400, "Invalid review remarks.");
  }
  return value.trim() || null;
}

// Trusted callers must authorize review permission and organizational scope before invoking these.
export async function approveLeaveRequest({
  requestId,
  reviewerUserId,
  reviewRemarks,
}) {
  return transition(
    requestId,
    reviewerUserId,
    status.APPROVED,
    remarks(reviewRemarks, false),
  );
}

export async function rejectLeaveRequest({
  requestId,
  reviewerUserId,
  reviewRemarks,
}) {
  return transition(
    requestId,
    reviewerUserId,
    status.REJECTED,
    remarks(reviewRemarks, true),
  );
}
