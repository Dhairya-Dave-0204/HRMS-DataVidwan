import mongoose from "mongoose";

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
  },
  {
    timestamps: true,
    collection: "employees",
  },
);

export const Employee = mongoose.model("Employee", employeeSchema);
