import mongoose from "mongoose";

import { validatePolicy } from "#src/config/attendance";
import { ATTENDANCE_CLASSIFICATION } from "#src/constants/attendanceStatus";

import {
  calendarDate,
  classifyDuration,
  elapsedSeconds,
  isLateArrival,
  isCanonicalDate,
  organizationTime,
  timestamp,
} from "#src/modules/attendance/utils/attendance.utils";

const policyField = (type) => ({
  type,
  required: true,
  immutable: true,
  cast: false,
});

const snapshotSchema = new mongoose.Schema(
  {
    expectedClockIn: policyField(String),
    expectedClockOut: policyField(String),
    fullDayMinimumSeconds: policyField(Number),
    halfDayMinimumSeconds: policyField(Number),
    lateGraceMinutes: policyField(Number),
    timezone: policyField(String),
  },
  { _id: false, versionKey: false },
);

const attendanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      immutable: true,
    },
    date: {
      type: Date,
      required: true,
      immutable: true,
      set: calendarDate,
      validate: isCanonicalDate,
    },
    clockInAt: { type: Date, required: true, immutable: true, set: timestamp },
    clockOutAt: { type: Date, default: null, set: timestamp },
    workingDurationSeconds: {
      type: Number,
      default: null,
      cast: false,
      validate: (value) =>
        value === null || (Number.isSafeInteger(value) && value >= 0),
    },
    classification: {
      type: String,
      default: null,
      enum: Object.values(ATTENDANCE_CLASSIFICATION),
    },
    isLate: { type: Boolean, required: true, immutable: true, cast: false },
    // Absence on legacy sessions means optional. Clock-in supplies the value explicitly.
    requiresWorkReport: { type: Boolean, immutable: true, cast: false },
    policySnapshot: { type: snapshotSchema, required: true, immutable: true },
  },
  { timestamps: true, collection: "attendances" },
);

attendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });

// Query updates bypass this document hook. Validate all finalization values together before updating.
attendanceSchema.pre("validate", function () {
  const {
    date,
    clockInAt,
    clockOutAt,
    workingDurationSeconds,
    classification,
    policySnapshot,
  } = this;
  if (!policySnapshot || !date || !clockInAt || !isCanonicalDate(date)) return;
  try {
    validatePolicy(policySnapshot);
  } catch (error) {
    this.invalidate("policySnapshot", error.message);
    return;
  }

  const day = date.toISOString().slice(0, 10);
  const start = organizationTime(clockInAt, policySnapshot.timezone);
  if (start.date !== day)
    this.invalidate("date", "Clock-in belongs to another organization date.");
  if (this.isLate !== isLateArrival(start, policySnapshot)) {
    this.invalidate(
      "isLate",
      "Punctuality disagrees with the recorded policy.",
    );
  }

  if (!clockOutAt) {
    if (workingDurationSeconds !== null)
      this.invalidate("workingDurationSeconds", "Open session.");
    if (classification !== null)
      this.invalidate("classification", "Open session.");
    return;
  }
  if (
    clockOutAt < clockInAt ||
    organizationTime(clockOutAt, policySnapshot.timezone).date !== day
  ) {
    this.invalidate(
      "clockOutAt",
      "Clock-out must follow clock-in on the same organization date.",
    );
  }
  const seconds = elapsedSeconds(clockInAt, clockOutAt);
  if (workingDurationSeconds !== seconds) {
    this.invalidate(
      "workingDurationSeconds",
      "Expected gross elapsed whole seconds.",
    );
  }
  if (classification !== classifyDuration(seconds, policySnapshot)) {
    this.invalidate(
      "classification",
      "Classification disagrees with the recorded policy.",
    );
  }
});

export const Attendance = mongoose.model("Attendance", attendanceSchema);
