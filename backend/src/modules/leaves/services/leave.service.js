import { approvedCoverage, coverageFields } from "#src/modules/leaves/services/leaveCoverage.service";
import { ATTENDANCE_CLASSIFICATION as work } from "#src/constants/attendanceStatus";
import { ApiError } from "#src/utils/ApiError";

import { LEAVE_CONFIG as policy } from "#src/config/leave";
import { LEAVE_TYPES } from "#src/constants/leaveTypes";

import {
  LEAVE_DURATION_TYPES as durations,
  LEAVE_STATUS,
} from "#src/constants/leaveStatus";

import {
  resolveEmployee,
  leaveTransaction,
} from "#src/modules/leaves/services/leaveTransaction";


import { Attendance } from "#src/modules/attendance/models/attendance.model";
import { isCanonicalDate } from "#src/modules/attendance/utils/attendance.utils";

import { getHolidaysByDateRange } from "#src/modules/holidays/services/holiday.service";

import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import {
  inclusiveDays,
  unitsToDays,
} from "#src/modules/leaves/utils/leave.utils";

import {
  calculateCharges,
  dateConflicts,
  dateKey,
  overlapConflicts,
  publicCharges,
} from "#src/modules/leaves/utils/leaveCalculation";

import {
  available,
  balanceConflict,
  publicBalance,
  readBalance,
  reserveBalance,
} from "#src/modules/leaves/services/leaveBalance.service";

export function getLeaveTypes() {
  const {
    timezone,
    maxAdvanceDays,
    maxRequestCalendarDays,
    allowHalfDay,
    allowBackdatedRequests,
    allowCrossYearRequests,
    sandwichPolicy,
  } = policy;
  return {
    timezone,
    leaveCycle: "CALENDAR_YEAR",
    leaveTypes: Object.values(LEAVE_TYPES).map((code) => {
      const { name, isPaid, annualUnits } = policy.leaveTypes[code];
      return {
        code,
        name,
        isPaid,
        annualEntitlementDays: isPaid ? unitsToDays(annualUnits) : null,
      };
    }),
    durationTypes: Object.values(durations),
    policy: {
      maxAdvanceDays,
      maxRequestCalendarDays,
      allowHalfDay,
      allowBackdatedRequests,
      allowCrossYearRequests,
      sandwichPolicy,
    },
  };
}

export async function checkSlots(
  employeeId,
  input,
  charges,
  session,
  excludeId,
) {
  const candidates = await LeaveRequest.find({
    employeeId,
    ...(excludeId && { _id: { $ne: excludeId } }),
    status: { $in: [LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED] },
    startDate: { $lte: input.endDate },
    endDate: { $gte: input.startDate },
  })
    .select("_id " + coverageFields)
    .session(session)
    .lean();
  const full = input.durationType === durations.FULL_DAY;
  const approved = approvedCoverage(candidates, input.startDate, new Date(+input.endDate + 86400000));
  const conflicts = overlapConflicts(charges, candidates);
  const records = await Attendance.find({
    employeeId,
    date: { $in: charges.map((item) => item.date) },
  }).select("date clockOutAt classification -_id").sort({ date: 1 }).session(session).lean();
  for (const { date, clockOutAt, classification } of records) {
    const key = dateKey(date);
    const opposite = approved.get(key)?.segments.some(s => s.durationType !== input.durationType);
    const compatible = clockOutAt instanceof Date && Number.isFinite(+clockOutAt) &&
      [work.HALF_DAY, work.INSUFFICIENT_HOURS].includes(classification);
    if (!full && !opposite && compatible) continue;
    conflicts.push({
      code: full ? "ATTENDANCE_EXISTS" : "HALF_DAY_ATTENDANCE_REVIEW_REQUIRED",
      message: full || opposite
        ? "Full-day leave coverage conflicts with recorded attendance."
        : "Half-day leave requires a completed half-day or insufficient-hours session when attendance exists.",
      date: key,
    });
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
    conflicts.push({
      code: "LEAVE_NOT_CONFIGURED",
      message: "Leave eligibility is not configured.",
    });
  } else if (
    !(leaveStartDate instanceof Date) ||
    !isCanonicalDate(leaveStartDate)
  ) {
    throw new ApiError(500, "Invalid stored eligibility.");
  } else if (startDate < leaveStartDate) {
    conflicts.push({
      code: "LEAVE_ELIGIBILITY_NOT_STARTED",
      message: "Leave starts before eligibility.",
    });
  }
  const result = {
    identity,
    isPaid,
    calendarDays,
    conflicts,
    balance: null,
    chargeableDates: [],
    excludedDays: [],
    totalUnits: null,
  };
  if (conflicts.length) return result;

  const exclusive = new Date(endDate);
  exclusive.setUTCDate(exclusive.getUTCDate() + 1);
  const holidays = await getHolidaysByDateRange(startDate, exclusive, session);
  Object.assign(result, calculateCharges(input, holidays));
  if (!result.totalUnits) {
    conflicts.push({
      code: "NO_CHARGEABLE_DATES",
      message: "No chargeable working dates.",
    });
    return result;
  }
  conflicts.push(
    ...(await checkSlots(employeeId, input, result.chargeableDates, session)),
  );
  if (isPaid) {
    result.balance = await readBalance(identity, session);
    const conflict = balanceConflict(result.balance, result.totalUnits);
    if (conflict) conflicts.push(conflict);
  }
  return result;
}

function publicRange(input, result) {
  return {
    leaveType: input.leaveType,
    year: result.identity.year,
    startDate: dateKey(input.startDate),
    endDate: dateKey(input.endDate),
    durationType: input.durationType,
    isPaid: result.isPaid,
    chargeableDates: publicCharges(result.chargeableDates),
  };
}

export async function previewLeave(userId, input, now = new Date()) {
  const employee = await resolveEmployee({ userId }, null);
  const result = await evaluate(employee, input, now, null);
  const { balance, calendarDays, excludedDays, totalUnits, conflicts } = result;
  const canApply = conflicts.length === 0;
  return {
    ...publicRange(input, result),
    calendarDays,
    excludedDays,
    chargeableDays: totalUnits === null ? null : unitsToDays(totalUnits),
    balance: balance
      ? {
          ...publicBalance(balance),
          availableAfterSubmissionDays: canApply
            ? unitsToDays(available(balance) - totalUnits)
            : null,
        }
      : null,
    canApply,
    conflicts,
    timezone: policy.timezone,
    serverTime: now.toISOString(),
  };
}

async function createPending(userId, input, now, session) {
  const employee = await resolveEmployee({ userId }, session);
  const result = await evaluate(employee, input, now, session);
  const { conflicts, identity, isPaid, chargeableDates, totalUnits } = result;
  if (conflicts.length)
    throw new ApiError(409, conflicts[0].message, conflicts);

  const {
    timezone,
    unitsPerDay,
    workingDays,
    sandwichPolicy,
    maxRequestCalendarDays,
  } = policy;
  const { startDate, endDate, durationType, reason } = input;
  const request = new LeaveRequest({
    ...identity,
    startDate,
    endDate,
    durationType,
    reason,
    chargeableDates,
    totalUnits,
    status: LEAVE_STATUS.PENDING,
    policySnapshot: {
      isPaid,
      timezone,
      unitsPerDay,
      workingDays,
      sandwichPolicy,
      maxRequestCalendarDays,
    },
  });
  request.$session(session);
  await request.validate();
  const balance = isPaid
    ? await reserveBalance(identity, result.balance, totalUnits, session)
    : null;
  await request.save({ session });
  return {
    request: {
      ...publicRange(request, result),
      id: String(request._id),
      reason: request.reason,
      status: request.status,
      totalDays: unitsToDays(request.totalUnits),
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
    },
    balance: balance
      ? {
          leaveType: request.leaveType,
          year: request.year,
          ...publicBalance(balance),
        }
      : null,
  };
}

export async function submitLeave(userId, input, now = new Date()) {
  return leaveTransaction((session) =>
    createPending(userId, input, now, session),
  );
}
