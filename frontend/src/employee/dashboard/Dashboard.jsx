import {
  DashboardOverview,
  DashboardCards,
  DashboardDetails,
} from "@/employee/dashboard/components/dashboardComponent.index";
import useDashboard from "@/employee/dashboard/hooks/useDashboard";

export default function Dashboard() {
  const {
    sections,
    activeSection,
    sectionItems,
    setSelectedSectionId,
    unreadAnnouncements,
    dailyReportSummary,
  } = useDashboard();
  return (
    <div className="space-y-6">
      <DashboardOverview />
      <DashboardCards
        {...{
          sections,
          activeSection,
          setSelectedSectionId,
          unreadAnnouncements,
          dailyReportSummary,
        }}
      />
      <DashboardDetails
        {...{ activeSection, sectionItems, unreadAnnouncements }}
      />
    </div>
  );
}
