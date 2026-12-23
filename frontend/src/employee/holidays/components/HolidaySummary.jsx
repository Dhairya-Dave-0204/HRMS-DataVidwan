import { Calendar, CheckCircle2, PartyPopper } from "lucide-react";

export default function HolidaySummary({ holidays, year }) {
  const upcoming = holidays.filter(
    (holiday) => holiday.status === "Upcoming",
  ).length;
  const cards = [
    {
      label: "Total Holidays (" + year + ")",
      count: holidays.length,
      icon: Calendar,
      color: "bg-accent-background text-secondary",
    },
    {
      label: "Remaining Upcoming",
      count: upcoming,
      icon: PartyPopper,
      color: "bg-warning/15 text-warning",
    },
    {
      label: "Completed",
      count: holidays.length - upcoming,
      icon: CheckCircle2,
      color: "bg-success/15 text-success",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map(({ label, count, icon: Icon, color }) => (
        <div
          key={label}
          className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border"
        >
          <div>
            <p className="text-xs font-semibold tracking-wide uppercase text-text-secondary">
              {label}
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">{count}</p>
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
