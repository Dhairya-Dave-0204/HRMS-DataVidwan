import DashboardCard from "@/employee/dashboard/components/DashboardCard";

export default function DashboardCards({
  sections,
  activeSection,
  setSelectedSectionId,
  dailyReportSummary,
  unreadAnnouncements,
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {sections.map((section) => (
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
