import mongoose from "mongoose";
import { ApiError } from "#src/utils/ApiError";
import { LEAVE_CONFIG as policy } from "#src/config/leave";
import { LEAVE_TYPES } from "#src/constants/leaveTypes";
import { LEAVE_DURATION_TYPES as durations, LEAVE_STATUS } from "#src/constants/leaveStatus";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Attendance } from "#src/modules/attendance/models/attendance.model";
import { isCanonicalDate } from "#src/modules/attendance/utils/attendance.utils";
import { getHolidaysByDateRange } from "#src/modules/holidays/services/holiday.service";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { inclusiveDays, unitsToDays } from "#src/modules/leaves/utils/leave.utils";
import {
  calculateCharges, dateConflicts, dateKey, overlapConflicts, publicCharges,
} from "#src/modules/leaves/utils/leaveCalculation";
import {
  available, balanceConflict, publicBalance, readBalance, reserveBalance,
} from "#src/modules/leaves/services/leaveBalance.service";

export function getLeaveTypes() {
  const { timezone, maxAdvanceDays, maxRequestCalendarDays, allowHalfDay,
    allowBackdatedRequests, allowCrossYearRequests, sandwichPolicy } = policy;
  return {
    timezone, leaveCycle: "CALENDAR_YEAR",
    leaveTypes: Object.values(LEAVE_TYPES).map((code) => {
      const { name, isPaid, annualUnits } = policy.leaveTypes[code];
      return { code, name, isPaid, annualEntitlementDays: isPaid ? unitsToDays(annualUnits) : null };
    }),
    durationTypes: Object.values(durations),
    policy: { maxAdvanceDays, maxRequestCalendarDays, allowHalfDay,
      allowBackdatedRequests, allowCrossYearRequests, sandwichPolicy },
  };
}

async function resolveEmployee(userId, session) {
  const fields = session ? "_id leaveCoordinationVersion" : "_id leaveStartDate";
  const employee = await Employee.findOne({ userId }).select(fields).session(session).lean();
  if (!employee) throw new ApiError(404, "Employee not found.");
  if (!session) return employee;

  // Serialize submissions before any eligibility, overlap or balance decisions.
  const version = employee.leaveCoordinationVersion;
  const legacy = !Object.hasOwn(employee, "leaveCoordinationVersion");
  if (!legacy && (!Number.isSafeInteger(version) || version < 0 || version >= Number.MAX_SAFE_INTEGER)) {
    throw new ApiError(500, "Invalid employee coordination version.");
  }
  const updated = await Employee.findOneAndUpdate(
    { _id: employee._id, userId, leaveCoordinationVersion: legacy ? { $exists: false } : version },
    { $inc: { leaveCoordinationVersion: 1 } },
    { session, returnDocument: "after", timestamps: false },
  ).select("_id leaveStartDate +leaveCoordinationVersion").lean();
  if (!updated || updated.leaveCoordinationVersion !== (legacy ? 1 : version + 1)) {
    throw new ApiError(500, "Employee coordination failed.");
  }
  return updated;
}

async function checkSlots(employeeId, input, charges, session) {
  const candidates = await LeaveRequest.find({
    employeeId,
    status: { $in: [LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED] },
    startDate: { $lte: input.endDate },
    endDate: { $gte: input.startDate },
  }).select("_id status chargeableDates.date chargeableDates.durationType").session(session).lean();
  const conflicts = overlapConflicts(charges, candidates);
  if (input.durationType === durations.FULL_DAY) {
    const records = await Attendance.find({
      employeeId, date: { $in: charges.map((item) => item.date) },
    }).select("date -_id").sort({ date: 1 }).session(session).lean();
    for (const { date } of records) {
      conflicts.push({ code: "ATTENDANCE_EXISTS", message: "Attendance already exists.", date: dateKey(date) });
    }
  }
  return conflicts;
}

async function evaluate(employee, input, now, session) {
  const { startDate, endDate, leaveType } = input;
  const { leaveStartDate, _id: employeeId } = employee;
  const identity = { employeeId, leaveType, year: startDate.getUTCFullYear() };
  const isPaid = policy.leaveTypes[leaveType].isPaid;
  const calendarDays = inclusiveDays(startDate, endDate);
  const conflicts = dateConflicts(input, now, calendarDays);
  if (leaveStartDate == null) {
    conflicts.push({ code: "LEAVE_NOT_CONFIGURED", message: "Leave eligibility is not configured." });
  } else if (!(leaveStartDate instanceof Date) || !isCanonicalDate(leaveStartDate)) {
    throw new ApiError(500, "Invalid stored eligibility.");
  } else if (startDate < leaveStartDate) {
    conflicts.push({ code: "LEAVE_ELIGIBILITY_NOT_STARTED", message: "Leave starts before eligibility." });
  }
  const result = {
    identity, isPaid, calendarDays, conflicts, balance: null,
    chargeableDates: [], excludedDays: [], totalUnits: null,
  };
  if (conflicts.length) return result;

  const exclusive = new Date(endDate);
  exclusive.setUTCDate(exclusive.getUTCDate() + 1);
  const holidays = await getHolidaysByDateRange(startDate, exclusive, session);
  Object.assign(result, calculateCharges(input, holidays));
  if (!result.totalUnits) {
    conflicts.push({ code: "NO_CHARGEABLE_DATES", message: "No chargeable working dates." });
    return result;
  }
  conflicts.push(...await checkSlots(employeeId, input, result.chargeableDates, session));
  if (isPaid) {
    result.balance = await readBalance(identity, session);
    const conflict = balanceConflict(result.balance, result.totalUnits);
    if (conflict) conflicts.push(conflict);
  }
  return result;
}

function publicRange(input, result) {
  return {
    leaveType: input.leaveType, year: result.identity.year,
    startDate: dateKey(input.startDate), endDate: dateKey(input.endDate),
    durationType: input.durationType, isPaid: result.isPaid,
    chargeableDates: publicCharges(result.chargeableDates),
  };
}

export async function previewLeave(userId, input, now = new Date()) {
  const employee = await resolveEmployee(userId, null);
  const result = await evaluate(employee, input, now, null);
  const { balance, calendarDays, excludedDays, totalUnits, conflicts } = result;
  const canApply = conflicts.length === 0;
  return {
    ...publicRange(input, result), calendarDays, excludedDays,
    chargeableDays: totalUnits === null ? null : unitsToDays(totalUnits),
    balance: balance ? {
      ...publicBalance(balance),
      availableAfterSubmissionDays: canApply ? unitsToDays(available(balance) - totalUnits) : null,
    } : null,
    canApply, conflicts, timezone: policy.timezone, serverTime: now.toISOString(),
  };
}

async function createPending(userId, input, now, session) {
  const employee = await resolveEmployee(userId, session);
  const result = await evaluate(employee, input, now, session);
  const { conflicts, identity, isPaid, chargeableDates, totalUnits } = result;
  if (conflicts.length) throw new ApiError(409, conflicts[0].message, conflicts);

  const { timezone, unitsPerDay, workingDays, sandwichPolicy, maxRequestCalendarDays } = policy;
  const { startDate, endDate, durationType, reason } = input;
  const request = new LeaveRequest({
    ...identity, startDate, endDate, durationType, reason, chargeableDates, totalUnits,
    status: LEAVE_STATUS.PENDING,
    policySnapshot: { isPaid, timezone, unitsPerDay, workingDays, sandwichPolicy, maxRequestCalendarDays },
  });
  request.$session(session);
  await request.validate();
  const balance = isPaid ? await reserveBalance(identity, result.balance, totalUnits, session) : null;
  await request.save({ session });
  return {
    request: {
      ...publicRange(request, result), id: String(request._id), reason: request.reason,
      status: request.status, totalDays: unitsToDays(request.totalUnits),
      createdAt: request.createdAt.toISOString(), updatedAt: request.updatedAt.toISOString(),
    },
    balance: balance ? { leaveType: request.leaveType, year: request.year, ...publicBalance(balance) } : null,
  };
}

export async function submitLeave(userId, input, now = new Date()) {
  let session;
  try {
    session = await mongoose.startSession();
    return await session.withTransaction(() => createPending(userId, input, now, session), {
      readConcern: { level: "snapshot" }, writeConcern: { w: "majority" },
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // Let the driver finish its retries before sanitizing persistence failures.
    if (error.hasErrorLabel?.("UnknownTransactionCommitResult") ||
        error.hasErrorLabel?.("TransientTransactionError") ||
        [20, 263, 251].includes(error.code) ||
        (error.name === "MongoRuntimeError" && /does not support sessions/i.test(error.message)) ||
        /Network|Timeout|ServerSelection|NotConnected|TopologyClosed|Transaction|Compatibility/.test(error.name)) {
      throw new ApiError(503, "Leave transaction unavailable.");
    }
    throw new ApiError(500, "Leave application failed.");
  } finally {
    await session?.endSession();
  }
}
