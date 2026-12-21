import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { isMenuPathAvailable } from "@/shared/components/Sidebar/sidebar.config";
import { X, ArrowUpRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ReminderTaskList from "@/shared/components/Notification/ReminderTaskList";
export default function NotificationDropdown({ notifications }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    pendingReminderTasks,
    unreadDirectNotifications,
    unreadAnnouncements,
    setShowNotifications,
    activeDirectList,
    handleMarkDirectNotificationRead,
    setReminderGroups,
    latestReminderGroups,
    setShowTaskPopup,
  } = notifications;
  return (
    <div className="absolute right-0 z-40 p-4 mt-2 border shadow-2xl w-72 sm:w-96 rounded-2xl bg-card border-border space-y-3">
      <div className="flex items-center justify-between pb-2.5 border-b border-border">
        <div>
          <h4 className="text-sm font-bold text-text-primary">Notifications</h4>
          <p className="text-[11px] text-text-secondary">
            {pendingReminderTasks} task{" "}
            {pendingReminderTasks === 1 ? "reminder" : "reminders"} •{" "}
            {unreadDirectNotifications} direct • {unreadAnnouncements}{" "}
            announcements
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNotifications(false)}
          aria-label="Close notifications"
          className="p-1 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-text-primary hover:bg-background"
        >
          <X size={15} />
        </button>
      </div>

      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
        <ReminderTaskList
          compact
          reminderSections={notifications.reminderSections}
          handleToggleReminderTask={notifications.handleToggleReminderTask}
        />
        {activeDirectList.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-text-primary">
                Employee Directory Alerts
              </span>
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-primary/10 text-primary">
                {unreadDirectNotifications} Unread
              </span>
            </div>

            <ul className="space-y-1.5">
              {activeDirectList.map((item) => (
                <li
                  key={item.id}
                  className="p-2.5 border rounded-xl bg-background border-border space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate text-text-primary">
                      {item.title}
                    </span>
                    <span className="text-[10px] font-semibold text-secondary shrink-0">
                      To: {item.recipientName}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-secondary">
                    {item.message}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-text-muted">
                    <span>
                      {item.priority} • {item.sentAt}
                    </span>
                    {!item.read ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleMarkDirectNotificationRead(item.id)
                        }
                        className="font-semibold cursor-pointer text-secondary hover:underline"
                      >
                        Mark read
                      </button>
                    ) : (
                      <span>Read</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-between p-3 border rounded-xl bg-background border-border">
          <div>
            <p className="text-xs font-bold text-text-primary">
              Company Announcements
            </p>
            <p className="text-[11px] text-text-secondary">
              {unreadAnnouncements} unread{" "}
              {unreadAnnouncements === 1 ? "notice" : "notices"}
            </p>
          </div>
          <button
            type="button"
            disabled={!hasPermission(user, PERMISSIONS.DASHBOARD_READ_OWN)}
            onClick={() => {
              setShowNotifications(false);
              navigate("/employee/announcements");
            }}
            className="disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center gap-1 text-xs font-semibold cursor-pointer text-secondary hover:text-secondary-hover"
          >
            <span>View</span>
            <ArrowUpRight size={13} />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-border">
        <button
          type="button"
          disabled={!isMenuPathAvailable("/employee/attendance")}
          onClick={() => {
            setShowNotifications(false);
            navigate("/employee/attendance");
          }}
          className="disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center gap-1 text-xs font-semibold cursor-pointer text-secondary hover:text-secondary-hover"
        >
          <span>Open Calendar</span>
          <ArrowUpRight size={13} />
        </button>

        {pendingReminderTasks > 0 && (
          <button
            type="button"
            onClick={() => {
              setReminderGroups(latestReminderGroups);
              setShowNotifications(false);
              setShowTaskPopup(true);
            }}
            className="text-xs font-semibold cursor-pointer text-text-secondary hover:text-text-primary"
          >
            Open Reminder Popup
          </button>
        )}
      </div>
    </div>
  );
}
