import { useLocation } from "react-router-dom";
import { useState, useSyncExternalStore } from "react";
import { subscribeToReadChanges } from "@/employee/announcements/utils/announcements";
import { getOffsetIsoDate } from "@/utils/date.utils";

import {
  CALENDAR_TASKS_KEY,
  TASK_POPUP_SHOWN_KEY,
  EMPLOYEE_NOTIFICATIONS_KEY,
  readReminderTaskGroups,
  readDirectNotifications,
  readUnreadAnnouncementCount,
} from "@/shared/components/Notification/notification.utils";

export default function useNotifications() {
  useLocation();

  const yesterdayIso = getOffsetIsoDate(-1);
  const todayIso = getOffsetIsoDate(0);
  const tomorrowIso = getOffsetIsoDate(1);

  const [reminderGroups, setReminderGroups] = useState(() =>
    readReminderTaskGroups(yesterdayIso, todayIso, tomorrowIso),
  );
  const [directNotifications, setDirectNotifications] = useState(() =>
    readDirectNotifications(),
  );
  const [showTaskPopup, setShowTaskPopup] = useState(() => {
    if (typeof document === "undefined") return false;
    const groups = reminderGroups;
    const incompleteCount =
      groups.yesterday.filter((t) => !t.done).length +
      groups.today.filter((t) => !t.done).length +
      groups.tomorrow.filter((t) => !t.done).length;
    try {
      return incompleteCount > 0 && sessionStorage.getItem(TASK_POPUP_SHOWN_KEY) !== "true";
    } catch {
      return false;
    }
  });
  const [showNotifications, setShowNotifications] = useState(false);

  const unreadAnnouncements = useSyncExternalStore(
    subscribeToReadChanges,
    readUnreadAnnouncementCount,
    readUnreadAnnouncementCount,
  );

  // Keep notification bar lists synchronized with latest localStorage updates
  const latestReminderGroups = showNotifications
    ? readReminderTaskGroups(yesterdayIso, todayIso, tomorrowIso)
    : reminderGroups;
  const latestDirectNotifications = showNotifications
    ? readDirectNotifications()
    : directNotifications;

  const dismissTaskPopup = () => {
    try {
      sessionStorage.setItem(TASK_POPUP_SHOWN_KEY, "true");
    } catch {
      // Dismiss even if browser storage is restricted.
    }
    setShowTaskPopup(false);
  };

  const handleToggleReminderTask = (groupKey, dateIso, taskId) => {
    const sourceGroups = showNotifications
      ? latestReminderGroups
      : reminderGroups;
    const nextGroupTasks = sourceGroups[groupKey].map((task) =>
      task.id === taskId ? { ...task, done: !task.done } : task,
    );
    setReminderGroups({
      ...sourceGroups,
      [groupKey]: nextGroupTasks,
    });

    try {
      const raw = localStorage.getItem(CALENDAR_TASKS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const map = parsed && typeof parsed === "object" ? parsed : {};
      const existingForDate = Array.isArray(map[dateIso]) ? map[dateIso] : [];
      if (existingForDate.length > 0) {
        map[dateIso] = existingForDate.map((task) =>
          task.id === taskId ? { ...task, done: !task.done } : task,
        );
      } else {
        map[dateIso] = nextGroupTasks;
      }
      localStorage.setItem(CALENDAR_TASKS_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  };

  const handleMarkDirectNotificationRead = (id) => {
    const next = latestDirectNotifications.map((item) =>
      item.id === id ? { ...item, read: true } : item,
    );
    setDirectNotifications(next);
    try {
      localStorage.setItem(EMPLOYEE_NOTIFICATIONS_KEY, JSON.stringify(next));
    } catch {
      // Keep the updated list in memory.
    }
  };

  const activeGroups = showNotifications
    ? latestReminderGroups
    : reminderGroups;
  const activeDirectList = showNotifications
    ? latestDirectNotifications
    : directNotifications;

  const reminderSections = [
    {
      key: "yesterday",
      title: `Previous Day (${yesterdayIso})`,
      badge: "Previous Day",
      badgeClass: "bg-warning/15 text-warning",
      dateIso: yesterdayIso,
      tasks: activeGroups.yesterday,
    },
    {
      key: "today",
      title: `Today (${todayIso})`,
      badge: "Today",
      badgeClass: "bg-accent-background text-secondary",
      dateIso: todayIso,
      tasks: activeGroups.today,
    },
    {
      key: "tomorrow",
      title: `Tomorrow (${tomorrowIso})`,
      badge: "Next Day",
      badgeClass: "bg-info/15 text-info",
      dateIso: tomorrowIso,
      tasks: activeGroups.tomorrow,
    },
  ].filter((section) => section.tasks.length > 0);

  const totalReminderTasks = reminderSections.reduce(
    (sum, section) => sum + section.tasks.length,
    0,
  );
  const pendingReminderTasks = reminderSections.reduce(
    (sum, section) => sum + section.tasks.filter((t) => !t.done).length,
    0,
  );
  const unreadDirectNotifications = activeDirectList.filter(
    (item) => !item.read,
  ).length;
  const totalNotificationCount =
    unreadAnnouncements + pendingReminderTasks + unreadDirectNotifications;

  return {
    reminderGroups,
    setReminderGroups,
    latestReminderGroups,
    showTaskPopup,
    setShowTaskPopup,
    showNotifications,
    setShowNotifications,
    unreadAnnouncements,
    dismissTaskPopup,
    handleToggleReminderTask,
    handleMarkDirectNotificationRead,
    activeDirectList,
    reminderSections,
    totalReminderTasks,
    pendingReminderTasks,
    unreadDirectNotifications,
    totalNotificationCount,
  };
}
