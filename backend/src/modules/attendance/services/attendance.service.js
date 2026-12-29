import { ATTENDANCE_CONFIG as config } from "#src/config/attendance";
import {
  ATTENDANCE_STATUS as status,
  ATTENDANCE_DAY_TYPES as days,
} from "#src/constants/attendanceStatus";
import { ApiError } from "#src/utils/ApiError";

import { Employee } from "#src/modules/employees/models/employee.model";
import {
  getMonthRange,
  buildMonthlyCalendar,
  calculateMonthlyStatistics,
} from "#src/modules/attendance/utils/attendanceHistory.utils";
import {
  getHolidaysByDateRange,
  isOrganizationHoliday,
} from "#src/modules/holidays/services/holiday.service";
import { Attendance } from "#src/modules/attendance/models/attendance.model";

import {
  classifyDuration,
  elapsedSeconds,
  isCanonicalDate,
  isLateArrival,
  organizationTime,
  parseCalendarDate,
} from "#src/modules/attendance/utils/attendance.utils";

const completedMessage = "Today's attendance has already been completed.";

const blocked = {
  ATTENDANCE_NOT_CONFIGURED: "Attendance is not configured for this employee.",
  ELIGIBILITY_NOT_STARTED: "Attendance eligibility has not started.",
  HOLIDAY: "Clock-in is not allowed on an organization holiday.",
  WEEKLY_OFF: "Clock-in is not allowed on a weekly off.",
};

function policyFields(policy) {
  const {
    expectedClockIn,
    expectedClockOut,
    fullDayMinimumSeconds,
    halfDayMinimumSeconds,
    lateGraceMinutes,
  } = policy;
  return {
    expectedClockIn,
    expectedClockOut,
    fullDayMinimumSeconds,
    halfDayMinimumSeconds,
    lateGraceMinutes,
  };
}

async function dayTypeFor(date) {
  if (await isOrganizationHoliday(date)) return days.HOLIDAY;
  return config.workingDays.includes(date.getUTCDay())
    ? days.WORKING_DAY
    : days.WEEKLY_OFF;
}

async function resolveEmployee(userId) {
  const employee = await Employee.findOne({ userId })
    .select("_id attendanceStartDate")
    .lean();
  if (!employee) throw new ApiError(404, "Employee not found.");

  const start = employee.attendanceStartDate;
  if (start != null && (!(start instanceof Date) || !isCanonicalDate(start))) {
    throw new ApiError(500, "Invalid employee attendance eligibility date.");
  }
  return employee;
}

async function loadToday(userId) {
  const now = new Date();
  const local = organizationTime(now, config.timezone);
  const date = parseCalendarDate(local.date);
  const employee = await resolveEmployee(userId);
  const start = employee.attendanceStartDate;
  const filter = { employeeId: employee._id, date };
  const [dayType, record] = await Promise.all([
    dayTypeFor(date),
    Attendance.findOne(filter).lean(),
  ]);
  const isEligible = start != null && start <= date;
  let restriction = null;
  if (start == null) restriction = "ATTENDANCE_NOT_CONFIGURED";
  else if (!isEligible) restriction = "ELIGIBILITY_NOT_STARTED";
  else if (dayType !== days.WORKING_DAY) restriction = dayType;

  return { now, local, filter, dayType, isEligible, restriction, record };
}

function serialize(today, record) {
  const policy = record ? record.policySnapshot : config;
  const completed = record?.clockOutAt != null;
  return {
    date: today.local.date,
    timezone: policy.timezone,
    dayType: today.dayType,
    isEligible: today.isEligible,
    status: !record
      ? status.NOT_CLOCKED_IN
      : completed
        ? status.COMPLETED
        : status.CLOCKED_IN,
    canClockIn: !record && !today.restriction,
    canClockOut: Boolean(record) && !completed,
    unavailableReason: !record
      ? today.restriction
      : completed
        ? "ATTENDANCE_COMPLETED"
        : null,
    attendance: record
      ? {
          id: record._id.toString(),
          clockInAt: record.clockInAt.toISOString(),
          clockOutAt: record.clockOutAt?.toISOString() ?? null,
          workingDurationSeconds: record.workingDurationSeconds,
          classification: record.classification,
          isLate: record.isLate,
        }
      : null,
    policy: policyFields(policy),
    serverTime: today.now.toISOString(),
  };
}

export async function getTodayAttendance(userId) {
  const today = await loadToday(userId);
  return serialize(today, today.record);
}

function duplicateClockIn(record) {
  return new ApiError(
    409,
    record.clockOutAt ? completedMessage : "You have already clocked in today.",
  );
}

export async function clockIn(userId) {
  const today = await loadToday(userId);
  if (today.record) throw duplicateClockIn(today.record);
  if (today.restriction) throw new ApiError(409, blocked[today.restriction]);

  const policySnapshot = { ...policyFields(config), timezone: config.timezone };
  try {
    const record = await Attendance.create({
      ...today.filter,
      clockInAt: today.now,
      isLate: isLateArrival(today.local, policySnapshot),
      policySnapshot,
    });
    return serialize(today, record);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const keys = error.keyPattern;
    if (
      keys?.employeeId === 1 &&
      keys.date === 1 &&
      Object.keys(keys).length === 2
    ) {
      const existing = await Attendance.findOne(today.filter).lean();
      if (existing) throw duplicateClockIn(existing);
    }
    throw new ApiError(500, "Unexpected attendance persistence conflict.");
  }
}

export async function clockOut(userId) {
  const today = await loadToday(userId);
  const { record, now, filter } = today;
  if (!record)
    throw new ApiError(409, "You must clock in before clocking out.");
  if (record.clockOutAt) throw new ApiError(409, completedMessage);
  if (!(record.clockInAt instanceof Date) || now < record.clockInAt) {
    throw new ApiError(
      409,
      "Attendance cannot be completed because the recorded times are inconsistent.",
    );
  }
  if (
    !record.policySnapshot ||
    record.workingDurationSeconds != null ||
    record.classification != null
  ) {
    throw new ApiError(409, "The attendance record is inconsistent.");
  }

  const seconds = elapsedSeconds(record.clockInAt, now);
  const changes = {
    clockOutAt: now,
    workingDurationSeconds: seconds,
    classification: classifyDuration(seconds, record.policySnapshot),
  };

  // Query validators cannot enforce the document's cross-field invariants.
  try {
    await new Attendance({ ...record, ...changes }).validate();
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    throw new ApiError(409, "The attendance record is inconsistent.");
  }

  const finalized = await Attendance.findOneAndUpdate(
    {
      ...filter,
      _id: record._id,
      clockInAt: record.clockInAt,
      clockOutAt: null,
      workingDurationSeconds: null,
      classification: null,
    },
    { $set: changes },
    { returnDocument: "after", runValidators: true },
  ).lean();

  if (!finalized) {
    const latest = await Attendance.findOne(filter).lean();
    if (latest?.clockOutAt) throw new ApiError(409, completedMessage);
    throw new ApiError(
      409,
      "Attendance changed. Retrieve today's attendance again.",
    );
  }
  return serialize(today, finalized);
}

export async function getAttendanceHistory(userId, query = {}) {
  const now = new Date();
  const { timezone, workingDays } = config;
  const { date: today } = organizationTime(now, timezone);
  const {
    year = Number(today.slice(0, 4)),
    month = Number(today.slice(5, 7)),
  } = query;
  const { start, end } = getMonthRange(year, month);
  const employee = await resolveEmployee(userId);

  const [records, holidays] = await Promise.all([
    Attendance.find({
      employeeId: employee._id,
      date: { $gte: start, $lt: end },
    })
      .select(
        "_id date clockInAt clockOutAt workingDurationSeconds classification isLate",
      )
      .lean(),
    getHolidaysByDateRange(start, end),
  ]);
  const calendar = buildMonthlyCalendar({
    start,
    end,
    today,
    workingDays,
    records,
    holidays,
    attendanceStartDate: employee.attendanceStartDate,
  });
  return {
    year,
    month,
    timezone,
    today,
    calendar,
    statistics: calculateMonthlyStatistics(calendar),
    serverTime: now.toISOString(),
  };
}
