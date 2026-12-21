import { useState } from "react";
import { DASHBOARD_SECTIONS } from "@/employee/dashboard/config/dashboard.config";

import {
  getTodayIsoDate,
  readWorkLog,
  readDailyReportSummary,
} from "@/employee/dashboard/utils/dashboard.utils";

import { readUnreadAnnouncementCount } from "@/shared/components/Notification/notification.utils";

export default function useDashboard() {
  const todayIso = getTodayIsoDate();
  const [selectedSectionId, setSelectedSectionId] = useState("attendance");

  const workLog = readWorkLog(todayIso);
  const unreadAnnouncements = readUnreadAnnouncementCount();
  const dailyReportSummary = readDailyReportSummary(todayIso);

  const activeSection =
    DASHBOARD_SECTIONS.find((section) => section.id === selectedSectionId) ||
    DASHBOARD_SECTIONS[0];

  const sectionItems =
    activeSection.id === "attendance"
      ? [
          {
            label: "Check-in Today",
            value: workLog.checkInTime || "Not clocked in",
            status: workLog.isClockedIn ? "Active" : workLog.checkInTime ? "Recorded" : "Pending",
          },
          {
            label: "Check-out Today",
            value: workLog.checkOutTime || "—",
            status: workLog.checkOutTime ? "Completed" : "Pending",
          },
          { label: "Present Days", value: "21 Days", status: "Current Month" },
        ]
      : activeSection.id === "daily-report"
        ? [
            {
              label: "Today's Status",
              value: dailyReportSummary.submittedToday
                ? "Submitted"
                : "Pending",
              status: dailyReportSummary.submittedToday
                ? "Logged"
                : "Action Needed",
            },
            {
              label: "Reports Logged",
              value: `${dailyReportSummary.total} Reports`,
              status: "Total",
            },
            {
              label: "Last Submitted",
              value: dailyReportSummary.latestTime,
              status: "Recent",
            },
          ]
        : activeSection.items;
  return {
    activeSection,
    sectionItems,
    setSelectedSectionId,
    unreadAnnouncements,
    dailyReportSummary,
  };
}
