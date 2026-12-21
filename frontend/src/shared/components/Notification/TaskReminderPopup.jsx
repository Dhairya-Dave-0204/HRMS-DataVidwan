import { useAuth } from "@/core/auth/useAuth";
import { isMenuPathAvailable } from "@/shared/components/Sidebar/sidebar.config";
import { createPortal } from "react-dom";
import { ListTodo, X, ArrowUpRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ReminderTaskList from "@/shared/components/Notification/ReminderTaskList";

export default function TaskReminderPopup({ notifications }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const {
    showTaskPopup,
    pendingReminderTasks,
    totalReminderTasks,
    dismissTaskPopup,
  } = notifications;
  if (!showTaskPopup) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="today-tasks-popup-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
    >
      <div className="w-full max-w-md p-6 border shadow-2xl rounded-2xl bg-card border-border space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-accent-background text-secondary shrink-0">
              <ListTodo size={20} />
            </div>
            <div>
              <h3
                id="today-tasks-popup-title"
                className="text-base font-bold text-text-primary"
              >
                Task Reminders
              </h3>
              <p className="text-xs text-text-secondary">
                You have {pendingReminderTasks} pending of {totalReminderTasks}{" "}
                {totalReminderTasks === 1 ? "task" : "tasks"} (including
                previous day &amp; upcoming reminders).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissTaskPopup}
            aria-label="Close tasks popup"
            className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-text-primary hover:bg-background"
          >
            <X size={18} />
          </button>
        </div>

        <ReminderTaskList
          reminderSections={notifications.reminderSections}
          handleToggleReminderTask={notifications.handleToggleReminderTask}
        />
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={dismissTaskPopup}
            className="px-4 py-2 text-sm font-semibold transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-secondary hover:text-text-primary"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!isMenuPathAvailable("/employee/attendance", user)}
            onClick={() => {
              dismissTaskPopup();
              navigate("/employee/attendance");
            }}
            className="disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
          >
            <span>Open Calendar</span>
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
