import { HOLIDAYS_MAP } from "@/employee/holidays/data/holidays";
import {
  LATE_DATES,
  SAMPLE_LEAVES,
} from "@/employee/attendance/data/attendance";

const LEAVE_REQUESTS_KEY = "hrms_demo_leave_requests";

export function toIsoDate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function readLeaves() {
  try {
    const saved = JSON.parse(localStorage.getItem(LEAVE_REQUESTS_KEY));
    if (Array.isArray(saved)) return [...SAMPLE_LEAVES, ...saved];
  } catch {
    // Use the sample records when storage is unavailable.
  }
  return SAMPLE_LEAVES;
}

export function buildMonth(date, today, workLog, leaves) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const start = new Date(year, month, 1).getDay();
  const length = new Date(year, month + 1, 0).getDate();
  const days = Array(start).fill(null);

  for (let day = 1; day <= length; day++) {
    const iso = toIsoDate(year, month, day);
    const weekday = (start + day - 1) % 7;
    const holiday = HOLIDAYS_MAP[iso];
    const leave =
      !holiday &&
      leaves.findLast(
        (item) =>
          item?.status === "Approved" &&
          item.fromDate <= iso &&
          iso <= item.toDate,
      );
    const cell = {
      day,
      iso,
      holiday,
      leave,
      isToday: iso === today,
      status: "Upcoming",
      checkIn: "—",
      checkOut: "—",
    };

    if (holiday) cell.status = "Holiday";
    else if (leave) cell.status = "Leave";
    else if (weekday === 0 || weekday === 6) cell.status = "Weekend";
    else if (cell.isToday) {
      cell.status = workLog.checkInTime ? "Present" : "Pending";
      cell.checkIn = workLog.checkInTime || "—";
      cell.checkOut = workLog.isClockedIn
        ? "Active"
        : workLog.checkOutTime || "—";
    } else if (iso < today) {
      const late = LATE_DATES.has(iso);
      cell.status = late ? "Late" : "Present";
      cell.checkIn = late ? "10:15 AM" : "09:08 AM";
      cell.checkOut = late ? "06:30 PM" : "06:10 PM";
    }
    days.push(cell);
  }
  return days;
}

export function monthStats(days) {
  const count = (status) => days.filter((day) => day?.status === status).length;
  const present = count("Present") + count("Late");
  const leaves = count("Leave");
  const total = present + leaves;
  const rate = total ? Math.round((100 * present) / total) : 100;
  return { present, leaves, holidays: count("Holiday"), rate };
}
