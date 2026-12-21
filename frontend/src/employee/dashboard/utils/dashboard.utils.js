export const WORK_LOG_STORAGE_KEY = "hrms_demo_work_log";

export function getTodayIsoDate() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function readWorkLog(todayIso) {
  const empty = { isClockedIn: false, checkInTime: null, checkOutTime: null };
  try {
    const raw = localStorage.getItem(WORK_LOG_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (parsed.date && parsed.date !== todayIso) {
      return empty;
    }
    return {
      isClockedIn: Boolean(parsed.isClockedIn),
      checkInTime: parsed.checkInTime || null,
      checkOutTime: parsed.checkOutTime || null,
    };
  } catch {
    return empty;
  }
}

export function readDailyReportSummary(todayIso) {
  try {
    const raw = localStorage.getItem("hrms_demo_daily_reports");
    if (!raw) {
      return { total: 2, latestTime: "06:05 PM", submittedToday: false };
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return { total: 0, latestTime: "—", submittedToday: false };
    }
    const todayReport = parsed.find((r) => r.date === todayIso);
    return {
      total: parsed.length,
      latestTime: todayReport?.submittedAt || parsed[0]?.submittedAt || "—",
      submittedToday: Boolean(todayReport),
    };
  } catch {
    return { total: 2, latestTime: "06:05 PM", submittedToday: false };
  }
}
