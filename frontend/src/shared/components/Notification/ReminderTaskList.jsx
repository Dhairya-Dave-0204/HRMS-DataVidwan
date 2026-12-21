import { CheckSquare, Square } from "lucide-react";

export default function ReminderTaskList({
  compact = false,
  reminderSections,
  handleToggleReminderTask,
}) {
  if (compact)
    return reminderSections.length === 0 ? (
      <p className="py-2 text-xs text-text-muted">
        No scheduled task reminders.
      </p>
    ) : (
      reminderSections.map((section) => (
        <div key={`notif-${section.key}`} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-text-primary">
              {section.title}
            </span>
            <span
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${section.badgeClass}`}
            >
              {section.badge}
            </span>
          </div>

          <ul className="space-y-1.5">
            {section.tasks.map((task) => (
              <li
                key={`notif-${section.key}-${task.id}`}
                className="border rounded-xl bg-background border-border"
              >
                <button
                  type="button"
                  onClick={() =>
                    handleToggleReminderTask(
                      section.key,
                      section.dateIso,
                      task.id,
                    )
                  }
                  className="flex items-center w-full gap-2 p-2.5 text-left cursor-pointer"
                >
                  {task.done ? (
                    <CheckSquare
                      size={15}
                      className="text-secondary shrink-0"
                    />
                  ) : (
                    <Square size={15} className="text-text-muted shrink-0" />
                  )}
                  <span
                    className={`text-xs font-medium truncate ${
                      task.done
                        ? "line-through text-text-muted"
                        : "text-text-primary"
                    }`}
                  >
                    {task.title}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))
    );
  return (
    <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
      {reminderSections.map((section) => (
        <div key={section.key} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-text-primary">
              {section.title}
            </span>
            <span
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${section.badgeClass}`}
            >
              {section.badge}
            </span>
          </div>

          <ul className="space-y-2">
            {section.tasks.map((task) => (
              <li
                key={`${section.key}-${task.id}`}
                className="border rounded-xl bg-background border-border"
              >
                <button
                  type="button"
                  onClick={() =>
                    handleToggleReminderTask(
                      section.key,
                      section.dateIso,
                      task.id,
                    )
                  }
                  className="flex items-center w-full gap-2.5 p-3 text-left cursor-pointer"
                >
                  {task.done ? (
                    <CheckSquare
                      size={17}
                      className="text-secondary shrink-0"
                    />
                  ) : (
                    <Square size={17} className="text-text-muted shrink-0" />
                  )}
                  <span
                    className={`text-sm font-medium ${
                      task.done
                        ? "line-through text-text-muted"
                        : "text-text-primary"
                    }`}
                  >
                    {task.title}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
