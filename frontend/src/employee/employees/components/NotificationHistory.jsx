import { Trash2 } from "lucide-react";

export default function NotificationHistory({ notifications, onDelete }) {
  return (
    <section className="p-6 border shadow-sm rounded-2xl bg-card border-border space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
        <div>
          <h2 className="text-lg font-bold text-text-primary">
            Employee Notifications
          </h2>
          <p className="text-xs text-text-secondary">
            Demo notifications saved on this device.
          </p>
        </div>
        <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
          {notifications.length} Saved
        </span>
      </div>

      {notifications.length === 0 ? (
        <p className="py-6 text-sm text-center text-text-secondary">
          No individual notifications saved yet. Click <strong>Notify</strong>{" "}
          next to any employee above to create one.
        </p>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-3 p-4 border rounded-xl bg-background border-border"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-text-primary">
                    {item.title}
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-accent-background text-secondary">
                    To: {item.recipientName} ({item.recipientId})
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                      item.priority === "Urgent"
                        ? "bg-error/15 text-error"
                        : item.priority === "Reminder"
                          ? "bg-warning/15 text-warning"
                          : "bg-info/15 text-info"
                    }`}
                  >
                    {item.priority}
                  </span>
                </div>
                <p className="text-xs text-text-secondary">{item.message}</p>
                <p className="text-[11px] text-text-muted">
                  Saved at {item.sentAt} • {item.read ? "Read" : "Unread"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onDelete(item.id)}
                aria-label={`Delete notification ${item.title}`}
                className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-error hover:bg-error/10"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
