import { ArrowUpRight } from "lucide-react";

export default function DashboardCard({
  section,
  isSelected,
  setSelectedSectionId,
  dailyReportSummary,
  unreadAnnouncements,
}) {
  const Icon = section.icon;
  return (
    <button
      key={section.id}
      type="button"
      onClick={() => setSelectedSectionId(section.id)}
      aria-pressed={isSelected}
      className={`relative overflow-hidden text-left p-5 rounded-2xl border cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${
        isSelected
          ? "bg-accent-background/10 border-secondary ring-1 ring-secondary/20 shadow-md"
          : "bg-card border-border shadow-sm hover:border-secondary/60"
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-4">
        <div
          className={`flex items-center justify-center w-11 h-11 rounded-xl ${
            isSelected
              ? "bg-secondary text-white shadow-sm"
              : "bg-accent-background text-secondary"
          }`}
        >
          <Icon size={21} />
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full ${
            isSelected
              ? "bg-secondary text-white"
              : "bg-background text-text-secondary"
          }`}
        >
          {section.id === "daily-report" && !dailyReportSummary.submittedToday
            ? "Pending"
            : section.badge}
          <ArrowUpRight size={13} />
        </span>
      </div>

      <p className="text-xs font-semibold tracking-wide uppercase text-text-secondary">
        {section.title}
      </p>
      <p className="mt-1 text-xl font-bold text-text-primary">
        {section.id === "daily-report"
          ? dailyReportSummary.submittedToday
            ? "Submitted"
            : "Pending"
          : section.metric}
      </p>
      <p className="mt-1 text-xs text-text-muted line-clamp-1">
        {section.id === "announcements"
          ? `${unreadAnnouncements} unread HR & team notices`
          : section.id === "daily-report"
            ? `${dailyReportSummary.total} reports logged`
            : section.subtitle}
      </p>

      {isSelected && (
        <span className="absolute bottom-0 left-0 h-1 w-full bg-secondary" />
      )}
    </button>
  );
}
