import ApprovedLeave from "@/employee/attendance/components/ApprovedLeave";
import { clockTime, duration } from "@/employee/attendance/utils/calendar";
import { statuses } from "@/employee/attendance/data/attendance";

export default function DayDetails({ day, selected, children }) {
  return (
    <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-3">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
            Selected Date
          </p>
          <h3 className="text-base font-bold text-text-primary">{selected}</h3>
        </div>
        {day && (
          <span
            className={
              "px-2.5 py-1 text-xs font-semibold rounded-full border " +
              statuses[day.classification][1]
            }
          >
            {statuses[day.classification][0]}
          </span>
        )}
      </div>
      {day?.dayType === "WEEKLY_OFF" && day.classification !== "WEEKLY_OFF" && (
        <p className="text-sm text-text-secondary">Weekly Off</p>
      )}
      {day?.holiday && (
        <div className="p-3.5 border rounded-xl bg-accent-background/60 border-secondary/30">
          <p className="text-xs font-semibold text-secondary">
            {day.holiday.type}
          </p>
          <p className="wrap-anywhere mt-1 text-sm font-bold text-text-primary">
            {day.holiday.name}
          </p>
        </div>
      )}
      <ApprovedLeave leave={day?.leave} />
      {day?.attendance && (
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 border rounded-xl bg-background border-border">
            <p className="text-[11px] font-medium text-text-secondary">
              Clock In
            </p>
            <p className="wrap-anywhere mt-1 text-sm font-bold text-text-primary">
              {clockTime(day.attendance.clockInAt)}
            </p>
          </div>
          <div className="p-3 border rounded-xl bg-background border-border">
            <p className="text-[11px] font-medium text-text-secondary">
              Clock Out
            </p>
            <p className="wrap-anywhere mt-1 text-sm font-bold text-text-primary">
              {clockTime(day.attendance.clockOutAt)}
            </p>
          </div>
        </div>
      )}

      <ApprovedLeave leave={day?.leave} />
      {day?.attendance && (
        <p className="text-sm text-text-secondary">
          Duration {duration(day.attendance.workingDurationSeconds)}
          {day.attendance.isLate && " (Late arrival)"}
        </p>
      )}
      {children}
    </section>
  );
}
