import { ArrowUpRight, PartyPopper } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { presentHoliday } from "@/employee/holidays/holidayDates";

export default function UpcomingHolidays({ calendar, available, onSelect }) {
  const { user } = useAuth();
  const holidays = calendar
    .filter((entry) => entry.holiday)
    .map(({ date, holiday }) => presentHoliday({ ...holiday, date }, date));

  return (
    <section className="p-5 space-y-4 border shadow-sm rounded-2xl bg-card border-border">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <PartyPopper size={18} className="text-secondary" />
          <h3 className="text-base font-bold text-text-primary">
            Holidays This Month
          </h3>
        </div>
        {hasPermission(user, PERMISSIONS.HOLIDAY_READ_ALL) && (
          <Link
            to="/employee/holidays"
            className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:text-secondary-hover"
          >
            All Holidays <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
      {available && !holidays.length && <p>No holidays this month.</p>}
      <div className="space-y-2.5">
        {holidays.map((holiday) => (
          <button
            key={holiday.date}
            type="button"
            onClick={() => onSelect(holiday.date)}
            className="flex items-center justify-between w-full p-3 text-left transition-all duration-150 border cursor-pointer rounded-xl bg-background border-border hover:border-secondary/60"
          >
            <div className="min-w-0 wrap-anywhere">
              <p className="text-sm font-semibold text-text-primary">
                {holiday.name}
              </p>
              <p className="text-xs text-text-secondary">{holiday.dateLabel}</p>
            </div>
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
              {holiday.day}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
