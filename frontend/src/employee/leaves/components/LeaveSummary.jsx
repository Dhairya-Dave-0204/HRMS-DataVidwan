import { CalendarDays, RefreshCw, Clock, CalendarCheck2 } from "lucide-react";
import { days } from "@/employee/leaves/utils/leaveRequests";

const cards = [
  {
    label: "Annual Allocation",
    field: "totalAllocatedDays",
    icon: CalendarDays,
    color: "bg-primary/10 text-primary",
  },
  {
    label: "Reserved Leave",
    field: "totalReservedDays",
    icon: RefreshCw,
    color: "bg-info/15 text-info",
  },
  {
    label: "Consumed Leave",
    field: "totalConsumedDays",
    icon: Clock,
    color: "bg-warning/15 text-warning",
  },
  {
    label: "Available Leave",
    field: "totalAvailableDays",
    icon: CalendarCheck2,
    color: "bg-accent-background text-secondary",
  },
];

export default function LeaveSummary({ summary }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map(({ label, field, icon: Icon, color }) => (
        <div
          key={label}
          className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border"
        >
          <div>
            <p className="text-xs font-semibold tracking-wide uppercase text-text-secondary">
              {label}
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {days(summary[field])}
            </p>
          </div>
          <div
            className={
              "flex items-center justify-center w-11 h-11 rounded-xl " + color
            }
          >
            <Icon size={21} />
          </div>
        </div>
      ))}
    </div>
  );
}
