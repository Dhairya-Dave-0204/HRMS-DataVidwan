import { HOLIDAY_TYPES } from "#src/constants/holidayTypes";

// Provisional development data from frontend/src/employee/holidays/data/holidays.js.
// The four "Optional" entries await classification and organization approval.
export const holidays = [
  { date: "2026-01-01", name: "New Year's Day", type: HOLIDAY_TYPES.NATIONAL },
  {
    date: "2026-01-14",
    name: "Makar Sankranti / Pongal",
    type: HOLIDAY_TYPES.FESTIVAL,
  },
  { date: "2026-01-26", name: "Republic Day", type: HOLIDAY_TYPES.NATIONAL },
  { date: "2026-03-04", name: "Holi", type: HOLIDAY_TYPES.FESTIVAL },
  {
    date: "2026-05-01",
    name: "Maharashtra Day / Labour Day",
    type: HOLIDAY_TYPES.NATIONAL,
  },
  {
    date: "2026-08-15",
    name: "Independence Day",
    type: HOLIDAY_TYPES.NATIONAL,
  },
  { date: "2026-08-28", name: "Raksha Bandhan", type: HOLIDAY_TYPES.FESTIVAL },
  {
    date: "2026-09-14",
    name: "Ganesh Chaturthi",
    type: HOLIDAY_TYPES.FESTIVAL,
  },
  { date: "2026-10-02", name: "Gandhi Jayanti", type: HOLIDAY_TYPES.NATIONAL },
  { date: "2026-10-20", name: "Dussehra", type: HOLIDAY_TYPES.FESTIVAL },
  { date: "2026-11-08", name: "Diwali", type: HOLIDAY_TYPES.FESTIVAL },
  { date: "2026-12-25", name: "Christmas Day", type: HOLIDAY_TYPES.NATIONAL },
  { date: "2027-01-01", name: "New Year's Day", type: HOLIDAY_TYPES.NATIONAL },
  { date: "2027-01-14", name: "Makar Sankranti", type: HOLIDAY_TYPES.FESTIVAL },
];
