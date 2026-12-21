import { DEFAULT_REPORTS } from "@/employee/daily-work-report/data/reports";

const storageKey = (userId) => "hrms_demo_daily_reports:" + userId;

export function readReports(userId) {
  try {
    const reports = JSON.parse(localStorage.getItem(storageKey(userId)));
    return Array.isArray(reports) ? reports : DEFAULT_REPORTS;
  } catch {
    return DEFAULT_REPORTS;
  }
}

export function saveReports(userId, reports) {
  localStorage.setItem(storageKey(userId), JSON.stringify(reports));
}

export function summarizeReports(reports, today) {
  const todayReport = reports.find((report) => report.date === today);
  return {
    submittedToday: Boolean(todayReport),
    total: reports.length,
    latestTime: reports[0]?.submittedAt || "—",
  };
}
