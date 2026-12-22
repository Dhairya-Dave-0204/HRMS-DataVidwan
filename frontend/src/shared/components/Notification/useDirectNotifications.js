import { useSyncExternalStore } from "react";
import toast from "react-hot-toast";
import { useAuth } from "@/core/auth/useAuth";

function subscribe(notify) {
  window.addEventListener("employee-notifications-changed", notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener("employee-notifications-changed", notify);
    window.removeEventListener("storage", notify);
  };
}

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse(raw) {
  try {
    const items = JSON.parse(raw);
    return Array.isArray(items) ? items.filter((item) => item?.id) : [];
  } catch {
    return [];
  }
}

export function useDirectNotifications() {
  const { user } = useAuth();
  const key = "hrms_demo_employee_notifications:" + user.id;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);

  function save(items) {
    try {
      localStorage.setItem(key, JSON.stringify(items));
      window.dispatchEvent(new Event("employee-notifications-changed"));
      return true;
    } catch {
      toast.error("Could not save notifications. Check browser storage.");
      return false;
    }
  }

  return { notifications: parse(raw), save };
}
