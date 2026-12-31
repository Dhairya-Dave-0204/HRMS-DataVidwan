import {
  requirementAtClockIn,
  reportingState,
  finalizeForClockOut,
} from "#src/modules/workReports/clockOut";
import { ApiError } from "#src/utils/ApiError";
import { ATTENDANCE_CONFIG as config } from "#src/config/attendance";

import {
  ATTENDANCE_STATUS as status,
  ATTENDANCE_DAY_TYPES as days,
} from "#src/constants/attendanceStatus";

import {
  coverageForDay,
  coverageRange,
} from "#src/modules/leaves/services/leaveCoverage.service";

import {
  leaveTransaction,
  resolveEmployee as coordinate,
} from "#src/modules/leaves/services/leaveTransaction";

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
  APPROVED_FULL_DAY_LEAVE:
    "Clock-in is unavailable during approved full-day leave.",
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

async function dayTypeFor(date, session) {
  if (await isOrganizationHoliday(date, session)) return days.HOLIDAY;
  return config.workingDays.includes(date.getUTCDay())
    ? days.WORKING_DAY
    : days.WEEKLY_OFF;
}

async function resolveEmployee(userId, session = null) {
  const employee = session
    ? await coordinate({ userId }, session)
    : await Employee.findOne({ userId })
        .select("_id attendanceStartDate")
        .lean();
  if (!employee) throw new ApiError(404, "Employee not found.");

  const start = employee.attendanceStartDate;
  if (start != null && (!(start instanceof Date) || !isCanonicalDate(start))) {
    throw new ApiError(500, "Invalid employee attendance eligibility date.");
  }
  return employee;
}

async function loadToday(
  userId,
  now = new Date(),
  session = null,
  opening = false,
) {
  const local = organizationTime(now, config.timezone);
  const date = parseCalendarDate(local.date);
  const employee = await resolveEmployee(userId, session);
  const start = employee.attendanceStartDate;
  const filter = { employeeId: employee._id, date };
  const record = await Attendance.findOne(filter).session(session).lean();
  if (opening && record) throw duplicateClockIn(record);
  const dayType = await dayTypeFor(date, session);
  const isEligible = start != null && start <= date;
  let restriction = null;
  if (start == null) restriction = "ATTENDANCE_NOT_CONFIGURED";
  else if (!isEligible) restriction = "ELIGIBILITY_NOT_STARTED";
  else if (dayType !== days.WORKING_DAY) restriction = dayType;
  if (opening && restriction) throw new ApiError(409, blocked[restriction]);

  const leave = await coverageForDay(employee._id, date, session);
  if (!restriction && leave?.coverage === "FULL_DAY")
    restriction = "APPROVED_FULL_DAY_LEAVE";

  return {
    employee,
    leave,
    now,
    local,
    filter,
    dayType,
    isEligible,
    restriction,
    record,
  };
}

function serialize(today, record) {
  const policy = record ? record.policySnapshot : config;
  const completed = record?.clockOutAt != null;
  return {
    date: today.local.date,
    leave: today.leave,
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

export async function getTodayAttendance(userId, permissions = []) {
  const today = await loadToday(userId);
  const result = serialize(today, today.record);
  result.workReport = await reportingState(today.record, permissions);
  if (result.canClockOut && result.workReport.status === "UNAVAILABLE") {
    result.canClockOut = false;
    result.unavailableReason = "DWR_UNAVAILABLE";
  }
  return result;
}

function duplicateClockIn(record) {
  return new ApiError(
    409,
    record.clockOutAt ? completedMessage : "You have already clocked in today.",
  );
}

export async function clockIn(userId, permissions = [], policy) {
  const now = new Date();
  return leaveTransaction(async (session) => {
    const today = await loadToday(userId, now, session, true);
    if (today.restriction) {
      const message = blocked[today.restriction];
      throw new ApiError(409, message, [{ code: today.restriction, message }]);
    }

    const requiresWorkReport = await requirementAtClockIn(
      today.employee,
      today.filter.date,
      permissions,
      policy,
    );
    const policySnapshot = {
      ...policyFields(config),
      timezone: config.timezone,
    };
    try {
      const [record] = await Attendance.create(
        [
          {
            ...today.filter,
            requiresWorkReport,
            clockInAt: now,
            isLate: isLateArrival(today.local, policySnapshot),
            policySnapshot,
          },
        ],
        { session },
      );
      if (
        !record?._id ||
        !record.employeeId.equals(today.filter.employeeId) ||
        +record.date !== +today.filter.date ||
        record.requiresWorkReport !== requiresWorkReport ||
        +record.clockInAt !== +now ||
        record.clockOutAt != null
      ) {
        throw new ApiError(500, "Invalid clock-in result.");
      }
      const data = serialize(today, record);
      if (!requiresWorkReport)
        data.workReport = await reportingState(record, permissions);
      return data;
    } catch (error) {
      if (error.code !== 11000) throw error;
      const keys = error.keyPattern;
      // A duplicate insert aborts the transaction, so never read again on this session.
      if (
        keys?.employeeId === 1 &&
        keys.date === 1 &&
        Object.keys(keys).length === 2
      ) {
        throw new ApiError(409, "You have already clocked in today.");
      }
      throw new ApiError(500, "Unexpected attendance persistence conflict.");
    }
  });
}

export async function clockOut(userId, permissions = [], input) {
  const now = new Date();
  const { today, finalized, workReport } = await leaveTransaction(
    async (session) => {
      const today = await loadToday(userId, now, session);
      const completed = await completeSession(
        today,
        session,
        permissions,
        input,
      );
      return { today, ...completed };
    },
  );
  return { ...serialize(today, finalized), workReport };
}

async function completeSession(today, session, permissions, input) {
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

  if (
    !record.employeeId.equals(filter.employeeId) ||
    +record.date !== +filter.date ||
    !Number.isFinite(+record.clockInAt) ||
    organizationTime(record.clockInAt, config.timezone).date !==
      today.local.date ||
    (record.requiresWorkReport !== undefined &&
      typeof record.requiresWorkReport !== "boolean")
  )
    throw new ApiError(500, "Invalid stored attendance identity.");

  const workReport = await finalizeForClockOut(
    record,
    permissions,
    input,
    now,
    session,
  );
  const seconds = elapsedSeconds(record.clockInAt, now);
  const changes = {
    clockOutAt: now,
    workingDurationSeconds: seconds,
    classification: classifyDuration(seconds, record.policySnapshot),
  };

  // Query validators cannot enforce the document's cross-field invariants.
  try {
    const candidate = new Attendance({ ...record, ...changes });
    candidate.$session(session);
    await candidate.validate();
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    throw new ApiError(409, "The attendance record is inconsistent.");
  }

  const finalized = await Attendance.findOneAndUpdate(
    {
      ...filter,
      _id: record._id,
      clockInAt: record.clockInAt,
      ...(record.requiresWorkReport ? { requiresWorkReport: true } : {}),
      clockOutAt: null,
      workingDurationSeconds: null,
      classification: null,
    },
    { $set: changes },
    { returnDocument: "after", runValidators: true, session },
  ).lean();

  if (!finalized) {
    const latest = await Attendance.findOne(filter).session(session).lean();
    if (latest?.clockOutAt) throw new ApiError(409, completedMessage);
    throw new ApiError(
      409,
      "Attendance changed. Retrieve today's attendance again.",
    );
  }
  if (
    !record._id.equals(finalized._id) ||
    !record.employeeId.equals(finalized.employeeId) ||
    +record.date !== +finalized.date ||
    +record.clockInAt !== +finalized.clockInAt ||
    record.requiresWorkReport !== finalized.requiresWorkReport ||
    record.isLate !== finalized.isLate ||
    +finalized.clockOutAt !== +now ||
    finalized.workingDurationSeconds !== seconds ||
    finalized.classification !== changes.classification
  ) {
    throw new ApiError(500, "Invalid clock-out result.");
  }
  await Attendance.hydrate(finalized).validate();
  return { finalized, workReport };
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

  const [records, holidays, coverage] = await Promise.all([
    Attendance.find({
      employeeId: employee._id,
      date: { $gte: start, $lt: end },
    })
      .select(
        "_id date clockInAt clockOutAt workingDurationSeconds classification isLate",
      )
      .lean(),
    getHolidaysByDateRange(start, end),
    coverageRange(employee._id, start, end),
  ]);
  const calendar = buildMonthlyCalendar({
    start,
    end,
    today,
    workingDays,
    records,
    holidays,
    coverage,
    attendanceStartDate: employee.attendanceStartDate,
  });
  return {
    year,
    month,
    timezone,
    today,
    calendar,
    statistics: calculateMonthlyStatistics(calendar, today),
    serverTime: now.toISOString(),
  };
}
