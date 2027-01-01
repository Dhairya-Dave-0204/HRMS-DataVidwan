import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { useLeaveData } from "@/employee/leaves/hooks/useLeaveData";
import { getLeaveBalances } from "@/employee/leaves/services/leaveService";
import { useAuth } from "@/core/auth/useAuth";
import { useTodayWorkReport } from "@/employee/daily-work-report/hooks/useWorkReport";
import {
  dashboardState,
  stamp,
  reasonText,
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
  const readReport = hasPermission(user, PERMISSIONS.WORK_REPORT_READ_OWN);
  const report = useTodayWorkReport(readReport && user.id);
  const dailyReportSummary = {
    label: report.loading ? "Loading…" : dashboardState(report.data),
    hint: report.error
      ? "Open reports to retry"
      : report.data?.report?.submittedAt
        ? stamp(report.data.report.submittedAt)
        : reasonText(report.data?.unavailableReason) || "Open daily report",
  };

  const readLeave = hasPermission(user, PERMISSIONS.LEAVE_READ_OWN);
  const leave = useLeaveData(getLeaveBalances, undefined, readLeave && user.id);
  const sections = getDashboardSections(
    todayIso,
    readLeave ? leave : null,
  ).filter((s) => s.id !== "daily-report" || readReport);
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
              label: "Today",
              value: dailyReportSummary.label,
              status: report.data?.date ?? "IST",
            },
            {
              label: "Last updated",
              value: stamp(report.data?.report?.updatedAt),
              status: "IST",
            },
            {
              label: "Feedback",
              value: report.data?.report?.managerFeedback ? "Available" : "—",
              status: report.error ? "Unavailable" : "Today",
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
