import { DASHBOARD_SECTIONS } from "@/employee/dashboard/config/dashboard.config";
import DashboardCard from "@/employee/dashboard/components/DashboardCard";

export default function DashboardCards({
  activeSection,
  setSelectedSectionId,
  dailyReportSummary,
  unreadAnnouncements,
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {DASHBOARD_SECTIONS.map((section) => (
        <DashboardCard
          key={section.id}
          section={section}
          isSelected={section.id === activeSection.id}
          setSelectedSectionId={setSelectedSectionId}
          dailyReportSummary={dailyReportSummary}
          unreadAnnouncements={unreadAnnouncements}
        />
      ))}
    </div>
  );
}
