import { Bell } from "lucide-react";

import useNotifications from "@/shared/components/Notification/useNotifications";
import NotificationDropdown from "@/shared/components/Notification/NotificationDropdown";
import TaskReminderPopup from "@/shared/components/Notification/TaskReminderPopup";

export default function Notifications() {
  const notifications = useNotifications();

  const { showNotifications, setShowNotifications, totalNotificationCount } =
    notifications;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setShowNotifications((prev) => !prev)}
        aria-label="Notifications"
        aria-expanded={showNotifications}
        title="Notifications & Task Reminders"
        className="relative p-2 transition-colors rounded-xl cursor-pointer text-text-secondary hover:text-text-primary hover:bg-background"
      >
        <Bell size={21} />

        {totalNotificationCount > 0 && (
          <span className="absolute top-0.5 right-0.5 flex items-center justify-center min-w-[16px] h-4 px-1 text-[10px] font-bold text-white rounded-full bg-warning">
            {totalNotificationCount}
          </span>
        )}
      </button>

      {showNotifications && (
        <NotificationDropdown notifications={notifications} />
      )}

      <TaskReminderPopup notifications={notifications} />
    </div>
  );
}
