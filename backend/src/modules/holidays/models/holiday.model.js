import mongoose from "mongoose";
import { HOLIDAY_TYPE_VALUES } from "#src/constants/holidayTypes";

// UTC midnight identifies the Asia/Kolkata calendar day, not its start instant.
export function parseHolidayDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith("0000")
  ) {
    throw new Error("Expected a YYYY-MM-DD calendar date.");
  }
  const date = new Date(value + "T00:00:00.000Z");
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error("Invalid calendar date.");
  }
  return date;
}

const holidaySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    date: {
      type: Date,
      required: true,
      set: (value) => (value instanceof Date ? value : parseHolidayDate(value)),
      validate: {
        validator: (date) => date.getTime() % 86400000 === 0,
        message: "Holiday dates must be UTC midnight.",
      },
    },
    type: { type: String, required: true, enum: HOLIDAY_TYPE_VALUES },
    description: {
      type: String,
      default: null,
      maxlength: 500,
      set: (value) =>
        typeof value === "string" ? value.trim() || null : value,
    },
  },
  { timestamps: true, collection: "holidays" },
);

holidaySchema.index({ date: 1 }, { unique: true });

export const Holiday = mongoose.model("Holiday", holidaySchema);
