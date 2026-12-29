import mongoose from "mongoose";
import { validateLeavePolicy } from "#src/config/leave";
import { LEAVE_STATUS, LEAVE_DURATION_TYPES } from "#src/constants/leaveStatus";
import { LEAVE_TYPES, PAID_LEAVE_TYPES } from "#src/constants/leaveTypes";

import {
  calendarDate,
  isCanonicalDate,
  timestamp,
} from "#src/modules/attendance/utils/attendance.utils";

import {
  durationUnits,
  inclusiveDays,
  validYear,
} from "#src/modules/leaves/utils/leave.utils";

const original = { required: true, immutable: true };
const day = {
  ...original,
  type: Date,
  set: calendarDate,
  validate: isCanonicalDate,
};
const duration = {
  ...original,
  type: String,
  cast: false,
  enum: Object.values(LEAVE_DURATION_TYPES),
};
const units = {
  ...original,
  type: Number,
  cast: false,
  validate: (value) => Number.isSafeInteger(value) && value > 0,
};
const actor = {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  default: null,
};
const eventTime = { type: Date, set: timestamp, default: null };
const embedded = { _id: false, strict: "throw" };

const chargeSchema = new mongoose.Schema(
  {
    date: day,
    durationType: duration,
    units,
  },
  embedded,
);

const snapshotSchema = new mongoose.Schema(
  {
    isPaid: { ...original, type: Boolean, cast: false },
    timezone: { ...original, type: String, cast: false },
    unitsPerDay: units,
    workingDays: {
      ...original,
      type: [{ type: Number, cast: false }],
      default: undefined,
      castNonArrays: false,
    },
    sandwichPolicy: { ...original, type: Boolean, cast: false },
    maxRequestCalendarDays: units,
  },
  embedded,
);

const requestSchema = new mongoose.Schema(
  {
    employeeId: {
      ...original,
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
    },
    leaveType: {
      ...original,
      type: String,
      cast: false,
      enum: Object.values(LEAVE_TYPES),
    },
    year: { ...original, type: Number, cast: false, validate: validYear },
    startDate: day,
    endDate: day,
    durationType: duration,
    chargeableDates: {
      ...original,
      type: [chargeSchema],
      default: undefined,
      castNonArrays: false,
    },
    totalUnits: units,
    reason: {
      ...original,
      type: String,
      cast: false,
      trim: true,
      minlength: 5,
      maxlength: 500,
    },
    status: {
      type: String,
      cast: false,
      required: true,
      enum: Object.values(LEAVE_STATUS),
      default: LEAVE_STATUS.PENDING,
    },
    policySnapshot: { ...original, type: snapshotSchema },
    reviewedBy: actor,
    reviewedAt: eventTime,
    reviewRemarks: {
      type: String,
      cast: false,
      trim: true,
      maxlength: 500,
      default: null,
    },
    cancelledBy: actor,
    cancelledAt: eventTime,
  },
  {
    timestamps: true,
    collection: "leaverequests",
    autoCreate: false,
    autoIndex: false,
  },
);

requestSchema.index({ employeeId: 1, createdAt: -1, _id: -1 });
requestSchema.index({ employeeId: 1, status: 1, startDate: 1, endDate: 1 });

function validateMetadata(doc) {
  const {
    status,
    reviewedBy,
    reviewedAt,
    reviewRemarks,
    cancelledBy,
    cancelledAt,
  } = doc;
  const reviewed =
    status === LEAVE_STATUS.APPROVED || status === LEAVE_STATUS.REJECTED;
  if (
    reviewed
      ? !reviewedBy || !reviewedAt
      : reviewedBy || reviewedAt || reviewRemarks != null
  ) {
    doc.invalidate("reviewedBy", "Review metadata disagrees with status.");
  }
  if (status === LEAVE_STATUS.REJECTED && !reviewRemarks) {
    doc.invalidate("reviewRemarks", "Rejection requires a reason.");
  }
  if (
    status === LEAVE_STATUS.CANCELLED
      ? !cancelledBy || !cancelledAt
      : cancelledBy || cancelledAt
  ) {
    doc.invalidate(
      "cancelledBy",
      "Cancellation metadata disagrees with status.",
    );
  }
}

function validateCharges(doc) {
  const { startDate, endDate, durationType, chargeableDates, policySnapshot } =
    doc;
  if (!chargeableDates?.length)
    return doc.invalidate("chargeableDates", "Expected chargeable dates.");
  if (!Object.values(LEAVE_DURATION_TYPES).includes(durationType)) return;
  const expected = durationUnits(durationType);
  if (
    expected === 1 &&
    (+startDate !== +endDate || chargeableDates.length !== 1)
  ) {
    doc.invalidate("durationType", "Half-day requests require a single date.");
  }
  let previous;
  let sum = 0;
  for (const entry of chargeableDates) {
    if (
      !entry?.date ||
      !isCanonicalDate(entry.date) ||
      entry.date < startDate ||
      entry.date > endDate ||
      (previous && entry.date <= previous) ||
      entry.durationType !== durationType ||
      entry.units !== expected ||
      (!policySnapshot.sandwichPolicy &&
        !policySnapshot.workingDays.includes(entry.date.getUTCDay()))
    ) {
      return doc.invalidate(
        "chargeableDates",
        "Invalid charge, working day or date order.",
      );
    }
    previous = entry.date;
    sum += entry.units;
  }
  if (sum !== doc.totalUnits)
    doc.invalidate("totalUnits", "Chargeable units do not match.");
}

requestSchema.pre("validate", function () {
  // Array methods can mutate an embedded snapshot without assigning its parent.
  if (
    !this.isNew &&
    (this.isModified("chargeableDates") || this.isModified("policySnapshot"))
  ) {
    this.invalidate(
      "policySnapshot",
      "Recorded application details cannot change.",
    );
  }
  validateMetadata(this);
  const { startDate, endDate, year, policySnapshot } = this;
  if (!policySnapshot || !startDate || !endDate) return;
  try {
    validateLeavePolicy(policySnapshot);
  } catch {
    return this.invalidate("policySnapshot", "Invalid recorded leave policy.");
  }
  if (policySnapshot.isPaid !== PAID_LEAVE_TYPES.includes(this.leaveType)) {
    this.invalidate(
      "policySnapshot.isPaid",
      "Paid classification disagrees with leave type.",
    );
  }
  if (
    !isCanonicalDate(startDate) ||
    !isCanonicalDate(endDate) ||
    startDate.getUTCFullYear() !== year ||
    endDate.getUTCFullYear() !== year ||
    startDate > endDate ||
    inclusiveDays(startDate, endDate) > policySnapshot.maxRequestCalendarDays
  ) {
    return this.invalidate(
      "endDate",
      "Invalid year, range or recorded length limit.",
    );
  }
  validateCharges(this);
});

export const LeaveRequest = mongoose.model("LeaveRequest", requestSchema);
