import { PartyPopper } from "lucide-react";
import { HOLIDAYS_MAP } from "@/employee/attendance/data/attendance";

export default function UpcomingHolidays({ today, onSelect }) {
  const holidays = Object.entries(HOLIDAYS_MAP)
    .filter(([date]) => date >= today)
    .slice(0, 4)
    .map(([date, { name }]) => {
      const local = new Date(date + "T00:00:00");
      return {
        date,
        name,
        label: local.toLocaleDateString("en-US", {
          month: "short",
          day: "2-digit",
          year: "numeric",
        }),
        day: local.toLocaleDateString("en-US", { weekday: "long" }),
      };
    });

  return (
    <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <PartyPopper size={18} className="text-secondary" />
          <h3 className="text-base font-bold text-text-primary">
            Upcoming Holidays
          </h3>
        </div>
      </div>
      {!holidays.length && <p>No upcoming holidays scheduled.</p>}
      <div className="space-y-2.5">
        {holidays.map((holiday) => (
          <button
            key={holiday.date}
            type="button"
            onClick={() => onSelect(holiday.date)}
            className="flex items-center justify-between w-full p-3 text-left transition-all duration-150 border rounded-xl cursor-pointer bg-background border-border hover:border-secondary/60"
          >
            <div>
              <p className="text-sm font-semibold text-text-primary">
                {holiday.name}
              </p>
              <p className="text-xs text-text-secondary">{holiday.label}</p>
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
