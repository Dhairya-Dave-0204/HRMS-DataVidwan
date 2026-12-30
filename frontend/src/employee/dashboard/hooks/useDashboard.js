import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { useLeaveData } from "@/employee/leaves/hooks/useLeaveData";
import { getLeaveBalances } from "@/employee/leaves/services/leaveService";
import { useAuth } from "@/core/auth/useAuth";
import {
  readReports,
  summarizeReports,
} from "@/employee/daily-work-report/utils/reports";
import { useState } from "react";
import { getDashboardSections } from "@/employee/dashboard/config/dashboard.config";

import {
  getTodayIsoDate,
  readWorkLog,
} from "@/employee/dashboard/utils/dashboard.utils";

import { readUnreadAnnouncementCount } from "@/shared/components/Notification/notification.utils";

export default function useDashboard() {
  const todayIso = getTodayIsoDate();
  const [selectedSectionId, setSelectedSectionId] = useState("attendance");

  const workLog = readWorkLog(todayIso);
  const unreadAnnouncements = readUnreadAnnouncementCount();
  const { user } = useAuth();
  const [reports] = useState(() => readReports(user.id));
  const dailyReportSummary = summarizeReports(reports, todayIso);

  const readLeave = hasPermission(user, PERMISSIONS.LEAVE_READ_OWN);
  const leave = useLeaveData(getLeaveBalances, undefined, readLeave && user.id);
  const sections = getDashboardSections(todayIso, readLeave ? leave : null);
  const activeSection =
    sections.find((section) => section.id === selectedSectionId) || sections[0];

  const sectionItems =
    activeSection.id === "attendance"
      ? [
          {
            label: "Check-in Today",
            value: workLog.checkInTime || "Not clocked in",
            status: workLog.isClockedIn
              ? "Active"
              : workLog.checkInTime
                ? "Recorded"
                : "Pending",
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
    sections,
    activeSection,
    sectionItems,
    setSelectedSectionId,
    unreadAnnouncements,
    dailyReportSummary,
  };
}
