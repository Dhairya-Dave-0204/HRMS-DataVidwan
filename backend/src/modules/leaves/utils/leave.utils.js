import { LEAVE_DURATION_TYPES } from "#src/constants/leaveStatus";

import {
  calendarDate,
  isCanonicalDate,
} from "#src/modules/attendance/utils/attendance.utils";

export const validYear = (year) =>
  Number.isSafeInteger(year) && year >= 1000 && year <= 9999;
export const validUnits = (units) => Number.isSafeInteger(units) && units >= 0;

export function inclusiveDays(start, end) {
  const first = calendarDate(start);
  const last = calendarDate(end);
  if (
    !first ||
    !last ||
    !isCanonicalDate(first) ||
    !isCanonicalDate(last) ||
    last < first
  ) {
    throw new Error("Invalid calendar range.");
  }
  return (last - first) / 86400000 + 1;
}

export function durationUnits(duration) {
  if (!Object.values(LEAVE_DURATION_TYPES).includes(duration))
    throw new Error("Invalid duration.");
  return duration === LEAVE_DURATION_TYPES.FULL_DAY ? 2 : 1;
}

export function unitsToDays(units) {
  if (!validUnits(units)) throw new Error("Invalid leave units.");
  return units / 2;
}

export function validBalance({ allocatedUnits, reservedUnits, consumedUnits }) {
  return (
    [allocatedUnits, reservedUnits, consumedUnits].every(validUnits) &&
    reservedUnits <= allocatedUnits - consumedUnits
  );
}
