import { statuses } from "@/employee/attendance/data/attendance";
import { getOrganizationDate } from "@/employee/holidays/holidayDates";

const time = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const pad = (n) => String(n).padStart(2, "0");

export function clockTime(timestamp) {
  return timestamp ? time.format(new Date(timestamp)) : "\u2014";
}

export function duration(seconds) {
  if (seconds == null) return "\u2014";
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map(pad)
    .join(":");
}

export function serverNow(data, now = performance.now()) {
  return Date.parse(data.serverTime) + now - data.receivedAt;
}

export function millisecondsToMidnight(data, now) {
  // Kolkata midnight falls at 18:30 UTC on this calendar date.
  return Date.parse(data.date + "T18:30:00Z") - serverNow(data, now);
}

export function elapsed(data, now) {
  const start = Date.parse(data.attendance.clockInAt);
  return Math.max(0, Math.floor((serverNow(data, now) - start) / 1000));
}

export function adjacentMonth(date, offset) {
  const first = new Date(date.slice(0, 7) + "-01T00:00:00Z");
  first.setUTCMonth(first.getUTCMonth() + offset);
  if (first.getUTCFullYear() < 1000 || first.getUTCFullYear() > 9999)
    return null;
  return first.toISOString().slice(0, 10);
}

export function buildMonth(calendar) {
  if (!calendar?.length) return [];
  const blanks = new Date(calendar[0].date).getUTCDay();
  return [...Array(blanks).fill(null), ...calendar];
}

const finalized = ["PRESENT", "HALF_DAY", "INSUFFICIENT_HOURS"];
const dayTypes = ["HOLIDAY", "WORKING_DAY", "WEEKLY_OFF"];
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const instant = (value) =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const validRecord = (record) =>
  record &&
  instant(record.clockInAt) &&
  typeof record.isLate === "boolean" &&
  (record.clockOutAt === null
    ? record.workingDurationSeconds === null
    : instant(record.clockOutAt) && count(record.workingDurationSeconds));

function validDate(data, date) {
  return (
    instant(data.serverTime) &&
    getOrganizationDate(new Date(data.serverTime)) === date
  );
}

export function todaySnapshot(data) {
  const record = data?.attendance;
  const completed = data?.status === "COMPLETED";
  const validSession =
    data?.status === "NOT_CLOCKED_IN"
      ? record === null
      : (completed || data?.status === "CLOCKED_IN") &&
        validRecord(record) &&
        completed === Boolean(record.clockOutAt) &&
        (completed
          ? finalized.includes(record.classification)
          : record.classification === null);
  if (
    !validSession ||
    !validDate(data, data.date) ||
    typeof data.canClockIn !== "boolean" ||
    typeof data.canClockOut !== "boolean" ||
    typeof data.isEligible !== "boolean" ||
    !dayTypes.includes(data.dayType) ||
    data.timezone !== "Asia/Kolkata" ||
    (data.canClockIn && record) ||
    (data.canClockOut && data.status !== "CLOCKED_IN")
  ) {
    throw new Error("Incomplete attendance response");
  }
  return { ...data, receivedAt: performance.now() };
}

const metrics = [
  "workingDays",
  "presentDays",
  "halfDays",
  "absentDays",
  "insufficientHoursDays",
  "incompleteDays",
  "activeDays",
  "lateArrivals",
  "holidays",
  "weeklyOffs",
  "pendingWorkingDays",
  "notEligibleDays",
  "totalWorkingDurationSeconds",
];

function validEntry(entry, date) {
  if (
    entry?.date !== date ||
    !Object.hasOwn(statuses, entry.classification) ||
    typeof entry.isEligible !== "boolean" ||
    !dayTypes.includes(entry.dayType)
  )
    return false;

  const { attendance, holiday, classification } = entry;
  if (
    holiday !== null &&
    (typeof holiday?.name !== "string" || typeof holiday.type !== "string")
  ) {
    return false;
  }
  if (entry.dayType === "HOLIDAY" && !holiday) return false;
  if (finalized.includes(classification))
    return validRecord(attendance) && Boolean(attendance.clockOutAt);
  if (classification === "CLOCKED_IN" || classification === "INCOMPLETE") {
    return validRecord(attendance) && attendance.clockOutAt === null;
  }
  return attendance === null;
}

export function validateHistory(data, requested) {
  const { year, month, calendar, statistics } = data;
  const prefix = year + "-" + pad(month);
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (
    !validDate(data, data.today) ||
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    prefix !== (requested || data.today.slice(0, 7)) ||
    !Array.isArray(calendar) ||
    calendar.length !== length ||
    statistics?.totalDays !== length ||
    !metrics.every((key) => count(statistics[key])) ||
    !calendar.every((entry, index) =>
      validEntry(entry, prefix + "-" + pad(index + 1)),
    )
  ) {
    throw new Error("Incomplete attendance history");
  }
  return data;
}

export function readError(error, section) {
  return error.response?.status === 403
    ? "Access to " + section + " is restricted."
    : "Could not load " + section + ". Please retry.";
}
