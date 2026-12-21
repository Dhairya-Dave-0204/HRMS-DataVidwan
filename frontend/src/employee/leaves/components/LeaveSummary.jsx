import { CalendarDays, RefreshCw, Clock, CalendarCheck2 } from "lucide-react";
import { totals } from "@/employee/leaves/data/leaves";

const cards = [
  { label: "Credited Leave", days: totals.credited, icon: CalendarDays, color: "bg-primary/10 text-primary" },
  { label: "Carry Forward Leave", days: totals.carryForward, icon: RefreshCw, color: "bg-info/15 text-info" },
  { label: "Leave Taken", days: totals.taken, icon: Clock, color: "bg-warning/15 text-warning" },
  { label: "Remaining Leave", days: totals.left, icon: CalendarCheck2, color: "bg-accent-background text-secondary" },
];

export default function LeaveSummary() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map(({ label, days, icon: Icon, color }) => (
        <div key={label} className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">{label}</p>
            <p className="mt-1 text-2xl font-bold text-text-primary">{days} Days</p>
          </div>
          <div className={"flex items-center justify-center w-11 h-11 rounded-xl " + color}>
            <Icon size={21} />
          </div>
        </div>
      ))}
    </div>
  );
}
