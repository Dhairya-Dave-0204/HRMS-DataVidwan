import {
  ATTENDANCE_CALENDAR_STATUS as status,
  ATTENDANCE_CLASSIFICATION,
  ATTENDANCE_DAY_TYPES as days,
} from "#src/constants/attendanceStatus";

export function getMonthRange(year, month) {
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

const dateKey = (date) => date.toISOString().slice(0, 10);
const byDate = (rows) => new Map(rows.map((row) => [dateKey(row.date), row]));

function recordedStatus(record, date, today) {
  if (date > today) throw new Error("Future attendance record.");
  const {
    clockInAt,
    clockOutAt,
    classification,
    workingDurationSeconds,
    isLate,
  } = record;
  if (!(clockInAt instanceof Date) || typeof isLate !== "boolean") {
    throw new Error("Invalid attendance session.");
  }
  if (clockOutAt == null) {
    if (classification != null || workingDurationSeconds != null) {
      throw new Error("Unexpected finalized fields on open attendance.");
    }
    return date === today ? status.CLOCKED_IN : status.INCOMPLETE;
  }
  if (
    !Object.values(ATTENDANCE_CLASSIFICATION).includes(classification) ||
    !Number.isSafeInteger(workingDurationSeconds) ||
    workingDurationSeconds < 0
  ) {
    throw new Error("Invalid finalized attendance.");
  }
  return classification;
}

function classify(record, date, today, isEligible, dayType) {
  if (record) return recordedStatus(record, date, today);
  if (!isEligible) return status.NOT_ELIGIBLE;
  if (dayType === days.HOLIDAY) return status.HOLIDAY;
  if (dayType === days.WEEKLY_OFF) return status.WEEKLY_OFF;
  return date < today ? status.ABSENT : status.PENDING;
}

function serializeAttendance(record) {
  if (!record) return null;
  return {
    id: String(record._id),
    clockInAt: record.clockInAt.toISOString(),
    clockOutAt: record.clockOutAt?.toISOString() ?? null,
    workingDurationSeconds: record.workingDurationSeconds ?? null,
    isLate: record.isLate,
  };
}

export function buildMonthlyCalendar({
  start,
  end,
  today,
  workingDays,
  attendanceStartDate,
  records,
  holidays,
}) {
  const attendanceByDate = byDate(records);
  const holidayByDate = byDate(holidays);
  const calendar = [];
  const cursor = new Date(start);
  while (cursor < end) {
    const date = dateKey(cursor);
    const record = attendanceByDate.get(date);
    const holiday = holidayByDate.get(date);
    const isEligible =
      attendanceStartDate != null && cursor >= attendanceStartDate;
    let dayType = days.WORKING_DAY;
    if (holiday) dayType = days.HOLIDAY;
    else if (!workingDays.includes(cursor.getUTCDay()))
      dayType = days.WEEKLY_OFF;

    calendar.push({
      date,
      dayType,
      isEligible,
      classification: classify(record, date, today, isEligible, dayType),
      attendance: serializeAttendance(record),
      holiday: holiday
        ? { id: String(holiday._id), name: holiday.name, type: holiday.type }
        : null,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return calendar;
}

const countFields = {
  [status.PRESENT]: "presentDays",
  [status.HALF_DAY]: "halfDays",
  [status.ABSENT]: "absentDays",
  [status.INSUFFICIENT_HOURS]: "insufficientHoursDays",
  [status.INCOMPLETE]: "incompleteDays",
  [status.CLOCKED_IN]: "activeDays",
  [status.HOLIDAY]: "holidays",
  [status.WEEKLY_OFF]: "weeklyOffs",
  [status.PENDING]: "pendingWorkingDays",
  [status.NOT_ELIGIBLE]: "notEligibleDays",
};

export function calculateMonthlyStatistics(calendar) {
  const stats = {
    totalDays: calendar.length,
    workingDays: 0,
    ...Object.fromEntries(
      Object.values(countFields).map((field) => [field, 0]),
    ),
    lateArrivals: 0,
    totalWorkingDurationSeconds: 0,
  };
  for (const entry of calendar) {
    stats[countFields[entry.classification]]++;
    if (entry.isEligible && entry.dayType === days.WORKING_DAY)
      stats.workingDays++;
    if (entry.attendance?.isLate) stats.lateArrivals++;
    stats.totalWorkingDurationSeconds +=
      entry.attendance?.workingDurationSeconds ?? 0;
  }
  return stats;
}
