import { cutoffMinutes } from "#src/config/attendance";
import { ATTENDANCE_CLASSIFICATION } from "#src/constants/attendanceStatus";

export function parseCalendarDate(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Expected YYYY-MM-DD with year 1000 through 9999.");
  }
  const date = new Date(value + "T00:00:00.000Z");
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error("Invalid calendar date.");
  }
  return date;
}

export function calendarDate(value) {
  if (value == null || value instanceof Date) return value;
  return parseCalendarDate(value);
}

export function isCanonicalDate(date) {
  return (
    date == null ||
    (date.getTime() % 86400000 === 0 &&
      date.getUTCFullYear() >= 1000 &&
      date.getUTCFullYear() <= 9999)
  );
}

// Reject rollover dates and timestamps without an explicit timezone before casting.
export function timestamp(value) {
  if (value == null || value instanceof Date) return value;
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
  ) {
    throw new Error("Expected an ISO timestamp with timezone.");
  }
  parseCalendarDate(value.slice(0, 10));
  return new Date(value);
}

export function organizationTime(instant, timezone) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  return {
    date: [parts.year, parts.month, parts.day].join("-"),
    milliseconds:
      (minutes * 60 + Number(parts.second)) * 1000 +
      instant.getUTCMilliseconds(),
  };
}

export function classifyDuration(seconds, policy) {
  if (seconds >= policy.fullDayMinimumSeconds)
    return ATTENDANCE_CLASSIFICATION.PRESENT;
  if (seconds >= policy.halfDayMinimumSeconds)
    return ATTENDANCE_CLASSIFICATION.HALF_DAY;
  return ATTENDANCE_CLASSIFICATION.INSUFFICIENT_HOURS;
}

export function isLateArrival(localTime, policy) {
  return localTime.milliseconds > cutoffMinutes(policy) * 60000;
}

export function elapsedSeconds(start, end) {
  return Math.floor((end.getTime() - start.getTime()) / 1000);
}
