import { useDirectNotifications } from "@/shared/components/Notification/useDirectNotifications";
import { useCalendarTasks } from "@/employee/attendance/hooks/useCalendarTasks";
import { useLocation } from "react-router-dom";
import { useState, useSyncExternalStore } from "react";
import { subscribeToReadChanges } from "@/employee/announcements/utils/announcements";
import { getOffsetIsoDate } from "@/utils/date.utils";

import {
  TASK_POPUP_SHOWN_KEY,
  readUnreadAnnouncementCount,
} from "@/shared/components/Notification/notification.utils";

export default function useNotifications() {
  useLocation();

  const yesterdayIso = getOffsetIsoDate(-1);
  const todayIso = getOffsetIsoDate(0);
  const tomorrowIso = getOffsetIsoDate(1);

  const { tasksByDate, updateTasks } = useCalendarTasks(todayIso);
  const activeGroups = {
    yesterday: (tasksByDate[yesterdayIso] ?? []).filter((task) => !task.done),
    today: tasksByDate[todayIso] ?? [],
    tomorrow: tasksByDate[tomorrowIso] ?? [],
  };
  const { notifications: activeDirectList, save } = useDirectNotifications();
  const [showTaskPopup, setShowTaskPopup] = useState(() => {
    if (typeof document === "undefined") return false;
    const groups = activeGroups;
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

  const dismissTaskPopup = () => {
    try {
      sessionStorage.setItem(TASK_POPUP_SHOWN_KEY, "true");
    } catch {
      // Dismiss even if browser storage is restricted.
    }
    setShowTaskPopup(false);
  };

  const handleToggleReminderTask = (dateIso, taskId) => {
    const tasks = tasksByDate[dateIso] ?? [];
    updateTasks(dateIso, tasks.map((task) =>
      task.id === taskId ? { ...task, done: !task.done } : task,
    ));
  };

  const handleMarkDirectNotificationRead = (id) => {
    save(activeDirectList.map((item) =>
      item.id === id ? { ...item, read: true } : item,
    ));
  };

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
