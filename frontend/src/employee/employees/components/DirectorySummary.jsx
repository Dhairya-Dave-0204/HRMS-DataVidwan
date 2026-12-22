import { Briefcase, Clock, UserCheck, Users } from "lucide-react";

export default function DirectorySummary({ employees }) {
  const presentCount = employees.filter(
    (emp) => emp.attendanceStatus !== "On Leave",
  ).length;
  const activeClockedInCount = employees.filter(
    (emp) => emp.clockOut === "Active",
  ).length;
  const reportedCount = employees.filter(
    (emp) => emp.reportingStatus === "Submitted",
  ).length;

  const summaryCards = [
    {
      label: "Total Employees",
      value: employees.length,
      icon: Users,
      accent: "bg-primary/10 text-primary",
    },
    {
      label: "Working Today",
      value: presentCount,
      icon: UserCheck,
      accent: "bg-success/15 text-success",
    },
    {
      label: "Currently Clocked In",
      value: activeClockedInCount,
      icon: Clock,
      accent: "bg-accent-background text-secondary",
    },
    {
      label: "Reports Submitted",
      value: reportedCount,
      icon: Briefcase,
      accent: "bg-info/15 text-info",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {summaryCards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                {card.label}
              </p>
              <p className="mt-1 text-2xl font-bold text-text-primary">
                {card.value}
              </p>
            </div>
            <div
              className={`flex items-center justify-center w-11 h-11 rounded-xl ${card.accent}`}
            >
              <Icon size={21} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
