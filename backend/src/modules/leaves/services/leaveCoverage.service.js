import { ApiError } from "#src/utils/ApiError";
import { LEAVE_STATUS, LEAVE_DURATION_TYPES as duration } from "#src/constants/leaveStatus";
import { LEAVE_TYPES } from "#src/constants/leaveTypes";
import { validateLeavePolicy } from "#src/config/leave";
import { isCanonicalDate } from "#src/modules/attendance/utils/attendance.utils";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { durationUnits, inclusiveDays, unitsToDays } from "#src/modules/leaves/utils/leave.utils";
import { dateKey } from "#src/modules/leaves/utils/leaveCalculation";

export const coverageFields =
  "status year startDate endDate leaveType durationType chargeableDates totalUnits policySnapshot";

function invalid() {
  throw new ApiError(500, "Invalid stored approved leave coverage.");
}

const canonical = value => value instanceof Date && isCanonicalDate(value);

function validateCharges(row) {
  const { startDate, endDate, year, chargeableDates, durationType, policySnapshot } = row;
  try {
    validateLeavePolicy(policySnapshot);
  } catch {
    invalid();
  }
  if (!canonical(startDate) || !canonical(endDate) || startDate > endDate ||
      startDate.getUTCFullYear() !== year || endDate.getUTCFullYear() !== year ||
      inclusiveDays(startDate, endDate) > policySnapshot.maxRequestCalendarDays ||
      typeof policySnapshot.isPaid !== "boolean" || !Object.values(LEAVE_TYPES).includes(row.leaveType) ||
      !Object.values(duration).includes(durationType) || !Array.isArray(chargeableDates) ||
      !chargeableDates.length) invalid();
  const units = durationUnits(durationType);
  if ((units === 1 && +startDate !== +endDate) || row.totalUnits !== units * chargeableDates.length) invalid();
  let previous;
  for (const item of chargeableDates) {
    if (!canonical(item?.date) || item.date < startDate || item.date > endDate ||
        (previous && item.date <= previous) || item.units !== units || item.durationType !== durationType ||
        (!policySnapshot.sandwichPolicy && !policySnapshot.workingDays.includes(item.date.getUTCDay()))) invalid();
    previous = item.date;
  }
}

// The range is half-open. Shared with the active-slot lookup during Leave evaluation.
export function approvedCoverage(rows, start, end) {
  const slots = new Map();
  for (const row of rows) {
    if (row.status !== LEAVE_STATUS.APPROVED) continue;
    validateCharges(row);
    for (const { date, durationType, units } of row.chargeableDates) {
      if (date < start || date >= end) continue;
      const key = dateKey(date);
      const day = slots.get(key) ?? { units: 0, paid: 0, segments: [] };
      if (day.units + units > 2 || day.segments.some(s => s.durationType === durationType)) invalid();
      const isPaid = row.policySnapshot.isPaid;
      day.units += units;
      if (isPaid) day.paid += units;
      day.segments.push({ leaveType: row.leaveType, durationType, days: unitsToDays(units), isPaid });
      slots.set(key, day);
    }
  }
  const result = new Map();
  for (const [key, { units, paid, segments }] of slots) {
    result.set(key, {
      coverage: units === 2 ? "FULL_DAY" : "HALF_DAY",
      approvedDays: unitsToDays(units),
      paidDays: unitsToDays(paid),
      unpaidDays: unitsToDays(units - paid),
      segments: segments.sort((a, b) => a.durationType.localeCompare(b.durationType)),
    });
  }
  return result;
}

export async function coverageRange(employeeId, start, end, session = null) {
  if (!employeeId || !canonical(start) || !(end instanceof Date) || !Number.isFinite(+end) ||
      +end % 86400000 || end <= start || end - start > 31 * 86400000) invalid();
  const rows = await LeaveRequest.find({
    employeeId, status: LEAVE_STATUS.APPROVED, startDate: { $lt: end }, endDate: { $gte: start },
  }).select(coverageFields + " -_id").session(session).lean();
  return approvedCoverage(rows, start, end);
}

export async function coverageForDay(employeeId, date, session = null) {
  const map = await coverageRange(employeeId, date, new Date(+date + 86400000), session);
  return map.get(dateKey(date)) ?? null;
}
