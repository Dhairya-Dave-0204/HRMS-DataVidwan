import { useMemo, useSyncExternalStore } from "react";
import toast from "react-hot-toast";

const CALENDAR_TASKS_KEY = "hrms_demo_calendar_tasks";

function snapshot() {
  try {
    return localStorage.getItem(CALENDAR_TASKS_KEY);
  } catch {
    return null;
  }
}

function subscribe(notify) {
  window.addEventListener("calendar-tasks-changed", notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener("calendar-tasks-changed", notify);
    window.removeEventListener("storage", notify);
  };
}

function parseTasks(raw, todayIso) {
  const defaults = {
    [todayIso]: [
      { id: "task-1", title: "Review Sprint 12 tasks", done: false },
      { id: "task-2", title: "Submit daily work report", done: true },
    ],
  };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object")
      return defaults;
    return Object.fromEntries(
      Object.entries(parsed).filter(([, tasks]) => Array.isArray(tasks)),
    );
  } catch {
    return defaults;
  }
}

export function useCalendarTasks(today) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const tasksByDate = useMemo(() => parseTasks(raw, today), [raw, today]);

  function updateTasks(date, tasks) {
    try {
      const next = { ...tasksByDate, [date]: tasks };
      localStorage.setItem(CALENDAR_TASKS_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("calendar-tasks-changed"));
      return true;
    } catch {
      toast.error("Could not save calendar tasks on this device.");
      return false;
    }
  }

  return { tasksByDate, updateTasks };
}
