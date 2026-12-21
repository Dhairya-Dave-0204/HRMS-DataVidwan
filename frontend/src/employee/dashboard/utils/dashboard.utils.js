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
