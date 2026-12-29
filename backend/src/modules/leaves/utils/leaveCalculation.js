import { LEAVE_CONFIG as policy } from "#src/config/leave";
import { LEAVE_DURATION_TYPES as durations } from "#src/constants/leaveStatus";

import {
  organizationTime,
  parseCalendarDate,
} from "#src/modules/attendance/utils/attendance.utils";

import {
  durationUnits,
  inclusiveDays,
  unitsToDays,
} from "#src/modules/leaves/utils/leave.utils";

export const dateKey = (date) => date.toISOString().slice(0, 10);

export function dateConflicts({ startDate, endDate }, now, calendarDays) {
  const today = parseCalendarDate(organizationTime(now, policy.timezone).date);
  const conflicts = [];
  if (!policy.allowBackdatedRequests && startDate < today) {
    conflicts.push({
      code: "BACKDATED_REQUEST",
      message: "Leave cannot start in the past.",
    });
  }
  // The validated end is the furthest date, so this bounds both endpoints.
  const limit = new Date(today);
  limit.setUTCDate(limit.getUTCDate() + policy.maxAdvanceDays);
  if (endDate > limit) {
    conflicts.push({
      code: "ADVANCE_LIMIT_EXCEEDED",
      message: "Leave exceeds the advance window.",
    });
  }
  if (
    !policy.allowCrossYearRequests &&
    startDate.getUTCFullYear() !== endDate.getUTCFullYear()
  ) {
    conflicts.push({
      code: "CROSS_YEAR_REQUEST",
      message: "Leave must fall within one calendar year.",
    });
  }
  if (calendarDays > policy.maxRequestCalendarDays) {
    conflicts.push({
      code: "REQUEST_DURATION_EXCEEDED",
      message: "Requested calendar range is too long.",
    });
  }
  return conflicts;
}

export function calculateCharges(
  { startDate, endDate, durationType },
  holidays,
  maxDays = policy.maxRequestCalendarDays,
) {
  const calendarDays = inclusiveDays(startDate, endDate);
  if (calendarDays > maxDays) throw new RangeError("Unbounded leave range.");
  const byDate = new Map(holidays.map((row) => [+row.date, row]));
  const chargeableDates = [];
  const excludedDays = [];
  const units = durationUnits(durationType);
  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    const holiday = byDate.get(+cursor);
    if (policy.excludeHolidays && holiday) {
      excludedDays.push({
        date: dateKey(cursor),
        reason: "HOLIDAY",
        holiday: {
          id: String(holiday._id),
          name: holiday.name,
          type: holiday.type,
        },
      });
    } else if (
      policy.excludeWeeklyOffs &&
      !policy.workingDays.includes(cursor.getUTCDay())
    ) {
      excludedDays.push({
        date: dateKey(cursor),
        reason: "WEEKLY_OFF",
        holiday: null,
      });
    } else {
      chargeableDates.push({ date: new Date(cursor), durationType, units });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return {
    chargeableDates,
    excludedDays,
    totalUnits: chargeableDates.length * units,
  };
}

export function publicCharges(charges) {
  return charges.map(({ date, durationType, units }) => ({
    date: dateKey(date),
    durationType,
    days: unitsToDays(units),
  }));
}

export function overlapConflicts(charges, candidates) {
  const requested = new Map(
    charges.map((item) => [+item.date, item.durationType]),
  );
  const conflicts = [];
  for (const candidate of candidates) {
    for (const { date, durationType } of candidate.chargeableDates) {
      const slot = requested.get(+date);
      if (
        slot &&
        (slot === durationType ||
          slot === durations.FULL_DAY ||
          durationType === durations.FULL_DAY)
      ) {
        conflicts.push({
          code: "OVERLAPPING_LEAVE",
          message: "An active leave request occupies this slot.",
          requestId: String(candidate._id),
          date: dateKey(date),
          durationType,
          status: candidate.status,
        });
      }
    }
  }
  return conflicts.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.requestId.localeCompare(b.requestId),
  );
}
