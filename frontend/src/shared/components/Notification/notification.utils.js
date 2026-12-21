import { ANNOUNCEMENTS } from "@/employee/announcements/data/announcements";
import { readStoredReadIds } from "@/employee/announcements/utils/announcements";

export const TASK_POPUP_SHOWN_KEY = "hrms_today_task_popup_shown";
export const EMPLOYEE_NOTIFICATIONS_KEY = "hrms_demo_employee_notifications";

export function readUnreadAnnouncementCount() {
  const readIds = readStoredReadIds();
  return ANNOUNCEMENTS.filter(({ id }) => !readIds.includes(id)).length;
}

export function readDirectNotifications() {
  try {
    const raw = localStorage.getItem(EMPLOYEE_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
