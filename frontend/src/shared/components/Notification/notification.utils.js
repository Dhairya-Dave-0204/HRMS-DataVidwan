import { ANNOUNCEMENTS } from "@/employee/announcements/data/announcements";
import { readStoredReadIds } from "@/employee/announcements/utils/announcements";

export const CALENDAR_TASKS_KEY = "hrms_demo_calendar_tasks";
export const TASK_POPUP_SHOWN_KEY = "hrms_today_task_popup_shown";
export const EMPLOYEE_NOTIFICATIONS_KEY = "hrms_demo_employee_notifications";

export function readUnreadAnnouncementCount() {
  const readIds = readStoredReadIds();
  return ANNOUNCEMENTS.filter(({ id }) => !readIds.includes(id)).length;
}

export function readReminderTaskGroups(yesterdayIso, todayIso, tomorrowIso) {
  const defaultToday = [
    { id: "task-1", title: "Review Sprint 12 tasks", done: false },
    { id: "task-2", title: "Submit daily work report", done: true },
  ];

  let taskMap = {};
  let hasStored = false;
  try {
    const raw = localStorage.getItem(CALENDAR_TASKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        taskMap = parsed;
        hasStored = true;
      }
    }
  } catch {
    taskMap = {};
  }

  const yesterdayTasks = Array.isArray(taskMap[yesterdayIso])
    ? taskMap[yesterdayIso].filter((t) => !t.done)
    : [];
  const todayTasks = hasStored
    ? Array.isArray(taskMap[todayIso])
      ? taskMap[todayIso]
      : []
    : defaultToday;
  const tomorrowTasks = Array.isArray(taskMap[tomorrowIso])
    ? taskMap[tomorrowIso]
    : [];

  return {
    yesterday: yesterdayTasks,
    today: todayTasks,
    tomorrow: tomorrowTasks,
  };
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
