export const ATTENDANCE_CONFIG = Object.freeze({
  timezone: "Asia/Kolkata",
  workingDays: Object.freeze([1, 2, 3, 4, 5]),
  expectedClockIn: "10:00",
  expectedClockOut: "17:00",
  fullDayMinimumSeconds: 7 * 60 * 60,
  halfDayMinimumSeconds: 3 * 60 * 60,
  lateGraceMinutes: 15,
});

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function cutoffMinutes({ expectedClockIn, lateGraceMinutes }) {
  const [hour, minute] = expectedClockIn.split(":").map(Number);
  return hour * 60 + minute + lateGraceMinutes;
}

export function validatePolicy(policy) {
  const {
    timezone,
    expectedClockIn,
    expectedClockOut,
    lateGraceMinutes,
    halfDayMinimumSeconds: half,
    fullDayMinimumSeconds: full,
  } = policy;

  if (typeof timezone !== "string" || !timezone.trim())
    throw new Error("Missing timezone.");
  new Intl.DateTimeFormat("en", { timeZone: timezone });

  if (
    !timePattern.test(expectedClockIn) ||
    !timePattern.test(expectedClockOut) ||
    expectedClockIn >= expectedClockOut
  ) {
    throw new Error("Expected same-day office hours in ascending HH:mm order.");
  }
  if (
    !Number.isSafeInteger(half) ||
    !Number.isSafeInteger(full) ||
    half <= 0 ||
    half >= full ||
    full >= 86400
  ) {
    throw new Error("Invalid attendance duration thresholds.");
  }
  if (
    !Number.isSafeInteger(lateGraceMinutes) ||
    lateGraceMinutes < 0 ||
    cutoffMinutes(policy) >= 1440
  ) {
    throw new Error("Grace period must end on the same calendar day.");
  }
}

export function validateAttendanceConfig(config) {
  validatePolicy(config);
  const days = config.workingDays;
  if (
    !Array.isArray(days) ||
    !days.length ||
    new Set(days).size !== days.length ||
    !days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
  ) {
    throw new Error("Expected unique weekday numbers from 0 to 6.");
  }
}

validateAttendanceConfig(ATTENDANCE_CONFIG);
