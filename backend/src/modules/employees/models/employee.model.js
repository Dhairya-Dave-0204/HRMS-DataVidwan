import mongoose from "mongoose";
import {
  calendarDate,
  isCanonicalDate,
} from "#src/modules/attendance/utils/attendance.utils";

const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

const emergencyContactSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    relationship: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },

    phoneNumber: {
      type: String,
      required: true,
      trim: true,
      match: [PHONE_REGEX, "Invalid emergency contact phone number."],
    },
  },
  {
    _id: false,
  },
);

const employeeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    employeeCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 30,
      match: [/^[A-Z0-9][A-Z0-9_-]*$/, "Invalid employee code."],
    },

    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    profileImage: {
      type: String,
      trim: true,
      maxlength: 2048,
      default: null,
    },

    designation: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },

    joiningDate: {
      type: Date, default: null, set: calendarDate, validate: isCanonicalDate,
    },

    attendanceStartDate: {
      type: Date,
      default: null,
      set: calendarDate,
      validate: {
        validator: isCanonicalDate,
        message: "Expected a UTC-midnight calendar date.",
      },
    },

    leaveStartDate: {
      type: Date,
      default: null,
      set: calendarDate,
      validate: {
        validator: isCanonicalDate,
        message: "Expected a UTC-midnight calendar date.",
      },
    },

    leaveCoordinationVersion: {
      type: Number,
      cast: false,
      select: false,
      default: 0,
      validate: (value) => Number.isSafeInteger(value) && value >= 0,
    },

    dateOfBirth: {
      type: Date,
      default: null,
      validate: {
        validator: (value) => {
          if (value === null) return true;

          return (
            Number.isFinite(value.getTime()) && value.getTime() <= Date.now()
          );
        },
        message: "Date of birth must be a valid past or present date.",
      },
    },

    phoneNumber: {
      type: String,
      trim: true,
      match: [PHONE_REGEX, "Invalid phone number."],
      default: null,
    },

    emergencyContact: {
      type: emergencyContactSchema,
      default: null,
    },

    bio: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    address: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: "employees",
  },
);

export const Employee = mongoose.model("Employee", employeeSchema);
