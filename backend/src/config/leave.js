import { ATTENDANCE_CONFIG } from "#src/config/attendance";
import { LEAVE_TYPES, PAID_LEAVE_TYPES } from "#src/constants/leaveTypes";

const flags = Object.freeze({
  allowHalfDay: true,
  allowSameDay: true,
  allowBackdatedRequests: false,
  allowCrossYearRequests: false,
  sandwichPolicy: false,
  excludeHolidays: true,
  excludeWeeklyOffs: true,
  automaticApproval: false,
  automaticAccrual: false,
  automaticProration: false,
  carryForward: false,
  encashment: false,
});

export const LEAVE_CONFIG = Object.freeze({
  timezone: ATTENDANCE_CONFIG.timezone,
  workingDays: ATTENDANCE_CONFIG.workingDays,
  cycleStartMonth: 1,
  unitsPerDay: 2,
  maxAdvanceDays: 365,
  maxRequestCalendarDays: 30,
  ...flags,
  leaveTypes: Object.freeze({
    CASUAL: Object.freeze({
      name: "Casual Leave",
      isPaid: true,
      annualUnits: 20,
    }),
    SICK: Object.freeze({ name: "Sick Leave", isPaid: true, annualUnits: 10 }),
    EARNED: Object.freeze({
      name: "Earned Leave",
      isPaid: true,
      annualUnits: 10,
    }),
    UNPAID: Object.freeze({
      name: "Leave Without Pay",
      isPaid: false,
      annualUnits: null,
    }),
  }),
});

const positive = (value) => Number.isSafeInteger(value) && value > 0;

// Validate recorded policy independently of today's thresholds and calendar.
export function validateLeavePolicy(policy) {
  const {
    timezone,
    workingDays,
    unitsPerDay,
    maxRequestCalendarDays,
    sandwichPolicy,
  } = policy;
  if (typeof timezone !== "string" || !timezone.trim())
    throw new Error("Missing leave timezone.");
  new Intl.DateTimeFormat("en", { timeZone: timezone });
  if (
    !Array.isArray(workingDays) ||
    !workingDays.length ||
    new Set(workingDays).size !== workingDays.length ||
    !workingDays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
  ) {
    throw new Error("Invalid leave working days.");
  }
  if (
    unitsPerDay !== 2 ||
    !positive(maxRequestCalendarDays) ||
    typeof sandwichPolicy !== "boolean"
  ) {
    throw new Error("Invalid leave units, request limit or sandwich policy.");
  }
}

export function validateLeaveConfig(config) {
  validateLeavePolicy(config);
  if (
    config.cycleStartMonth !== 1 ||
    !positive(config.maxAdvanceDays) ||
    Object.keys(flags).some((key) => typeof config[key] !== "boolean")
  ) {
    throw new Error("Invalid leave cycle, advance limit or policy flags.");
  }
  const types = Object.values(LEAVE_TYPES);
  if (Object.keys(config.leaveTypes ?? {}).length !== types.length) {
    throw new Error("Expected all supported leave types.");
  }
  for (const type of types) {
    const entry = config.leaveTypes[type];
    const paid = PAID_LEAVE_TYPES.includes(type);
    if (
      typeof entry?.name !== "string" ||
      !entry.name.trim() ||
      entry.isPaid !== paid ||
      (paid ? !positive(entry.annualUnits) : entry.annualUnits !== null)
    ) {
      throw new Error("Invalid leave configuration for " + type);
    }
  }
}

validateLeaveConfig(LEAVE_CONFIG);
