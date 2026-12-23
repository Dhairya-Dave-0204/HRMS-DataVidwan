import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

import { getOffsetIsoDate } from "@/utils/date.utils";
import { annualHolidays } from "@/employee/holidays/data/holidays";

import {
  HolidaySummary,
  HolidayTable,
} from "@/employee/holidays/components/holidayComponent.index";

export default function Holidays() {
  const today = getOffsetIsoDate();
  const holidays = annualHolidays.map((holiday) => ({
    ...holiday,
    status: holiday.iso >= today ? "Upcoming" : "Completed",
  }));

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            2026 Annual Holiday Calendar
          </h1>
          <p className="text-sm text-text-secondary">
            Complete list of all {holidays.length} company holidays for the year
            2026.
          </p>
        </div>

        <Link
          to="/employee/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border cursor-pointer rounded-xl bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <HolidaySummary holidays={holidays} />
      <HolidayTable holidays={holidays} />
    </div>
  );
}
