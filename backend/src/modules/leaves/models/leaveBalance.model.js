import mongoose from "mongoose";
import { PAID_LEAVE_TYPES } from "#src/constants/leaveTypes";

import {
  validBalance,
  validUnits,
  validYear,
} from "#src/modules/leaves/utils/leave.utils";

const units = {
  type: Number,
  cast: false,
  required: true,
  validate: validUnits,
};
const balanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      immutable: true,
    },
    year: {
      type: Number,
      cast: false,
      required: true,
      immutable: true,
      validate: validYear,
    },
    leaveType: {
      type: String,
      cast: false,
      required: true,
      immutable: true,
      enum: PAID_LEAVE_TYPES,
    },
    allocatedUnits: units,
    reservedUnits: { ...units, default: 0 },
    consumedUnits: { ...units, default: 0 },
  },
  {
    timestamps: true,
    collection: "leavebalances",
    autoCreate: false,
    autoIndex: false,
  },
);

balanceSchema.index({ employeeId: 1, year: 1, leaveType: 1 }, { unique: true });

balanceSchema.virtual("availableUnits").get(function () {
  return this.allocatedUnits - this.reservedUnits - this.consumedUnits;
});

// Query updates and $inc also require transactional sufficient-balance predicates.
balanceSchema.pre("validate", function () {
  if (!validBalance(this))
    this.invalidate("allocatedUnits", "Invalid allocation or counters.");
});

export const LeaveBalance = mongoose.model("LeaveBalance", balanceSchema);
