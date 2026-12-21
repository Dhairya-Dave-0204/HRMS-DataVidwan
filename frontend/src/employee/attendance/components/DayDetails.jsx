import { dayBadgeStyle } from "@/employee/attendance/data/attendance";

export default function DayDetails({ day, children }) {
  return (
    <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-3">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
            Selected Date
          </p>
          <h3 className="text-base font-bold text-text-primary">{day.iso}</h3>
        </div>
        <span
          className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
            dayBadgeStyle[day.status] ||
            "bg-background text-text-secondary border-border"
          }`}
        >
          {day.status}
        </span>
      </div>

      {day.holiday ? (
        <div className="p-3.5 border rounded-xl bg-accent-background/60 border-secondary/30">
          <p className="text-xs font-semibold text-secondary">
            {day.holiday.type}
          </p>
          <p className="mt-1 text-sm font-bold text-text-primary">
            {day.holiday.name}
          </p>
        </div>
      ) : day.leave ? (
        <div className="p-3.5 border rounded-xl bg-error/10 border-error/25">
          <p className="text-xs font-semibold text-error">
            {day.leave.type} ({day.leave.status})
          </p>
          <p className="mt-1 text-sm font-medium text-text-primary">
            Reason: {day.leave.reason}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 border rounded-xl bg-background border-border">
            <p className="text-[11px] font-medium text-text-secondary">
              Clock In
            </p>
            <p className="mt-1 text-sm font-bold text-text-primary">
              {day.checkIn}
            </p>
          </div>
          <div className="p-3 border rounded-xl bg-background border-border">
            <p className="text-[11px] font-medium text-text-secondary">
              Clock Out
            </p>
            <p className="mt-1 text-sm font-bold text-text-primary">
              {day.checkOut}
            </p>
          </div>
        </div>
      )}

      {children}
    </section>
  );
}
