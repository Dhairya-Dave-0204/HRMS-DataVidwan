import { ArrowUpRight, PartyPopper } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { upcomingHolidays } from "@/employee/holidays/data/holidays";

export default function UpcomingHolidays({ today, onSelect }) {
  const { user } = useAuth();
  const holidays = upcomingHolidays(today, 4);

  return (
    <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <PartyPopper size={18} className="text-secondary" />
          <h3 className="text-base font-bold text-text-primary">
            Upcoming Holidays
          </h3>
        </div>
        {hasPermission(user, PERMISSIONS.DASHBOARD_READ_OWN) && (
          <Link
            to="/employee/holidays"
            className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:text-secondary-hover"
          >
            All 2026 <ArrowUpRight size={14} />
          </Link>
        )}
      </div>
      {!holidays.length && <p>No upcoming holidays scheduled.</p>}
      <div className="space-y-2.5">
        {holidays.map((holiday) => (
          <button
            key={holiday.iso}
            type="button"
            onClick={() => onSelect(holiday.iso)}
            className="flex items-center justify-between w-full p-3 text-left transition-all duration-150 border rounded-xl cursor-pointer bg-background border-border hover:border-secondary/60"
          >
            <div>
              <p className="text-sm font-semibold text-text-primary">
                {holiday.name}
              </p>
              <p className="text-xs text-text-secondary">{holiday.date}</p>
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
