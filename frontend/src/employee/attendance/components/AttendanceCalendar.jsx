import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ListTodo,
} from "lucide-react";

import { WEEKDAYS, statuses } from "@/employee/attendance/data/attendance";
import { adjacentMonth } from "@/employee/attendance/utils/calendar";

export default function AttendanceCalendar({
  calendarDays,
  loading,
  error,
  retry,
  selectedIso,
  tasksByDate,
  onSelect,
  today,
}) {
  const monthLabel = new Date(selectedIso).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const previous = adjacentMonth(selectedIso, -1);
  const next = adjacentMonth(selectedIso, 1);

  return (
    <section className="min-w-0 p-6 space-y-5 overflow-x-auto border shadow-sm lg:col-span-8 rounded-2xl bg-card border-border">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-accent-background text-secondary">
            <CalendarIcon size={18} />
          </div>
          <h2 className="text-lg font-bold text-text-primary">{monthLabel}</h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!previous}
            onClick={() => onSelect(previous)}
            aria-label="Previous month"
            className="p-2 transition-colors border cursor-pointer rounded-xl bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => onSelect(today)}
            className="px-3 py-1.5 text-xs font-semibold transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
          >
            Today
          </button>
          <button
            type="button"
            disabled={!next}
            onClick={() => onSelect(next)}
            aria-label="Next month"
            className="p-2 transition-colors border cursor-pointer rounded-xl bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {loading && <p role="status">Loading monthly history...</p>}
      {error && (
        <p role="alert" className="text-sm text-error">
          {error}{" "}
          <button type="button" className="underline" onClick={retry}>
            Retry history
          </button>
        </p>
      )}
      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-2 text-center min-w-140">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="py-1.5 text-xs font-semibold uppercase tracking-wider text-text-secondary"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Cells */}
      <div className="grid content-start grid-cols-7 gap-2 min-w-140 min-h-96">
        {calendarDays.map((cell, index) => {
          if (!cell) {
            return (
              <div
                key={`empty-${index}`}
                className="h-20 rounded-xl bg-background/40"
              />
            );
          }

          const [label, style] = statuses[cell.classification];
          const isSelected = cell.date === selectedIso;
          const cellTasks = tasksByDate[cell.date] || [];
          const pendingTasksCount = cellTasks.filter((t) => !t.done).length;

          return (
            <button
              key={cell.date}
              title={[
                cell.date,
                label,
                cell.holiday?.name,
                cell.leave && cell.leave.approvedDays + " day approved leave",
              ]
                .filter(Boolean)
                .join(" - ")}
              aria-current={cell.date === today ? "date" : undefined}
              aria-pressed={isSelected}
              type="button"
              onClick={() => onSelect(cell.date)}
              className={`flex min-w-0 flex-col items-start justify-between min-h-24 p-2 text-left border rounded-xl transition-all duration-150 cursor-pointer ${
                style
              } ${
                isSelected
                  ? "ring-2 ring-primary shadow-sm"
                  : cell.date === today
                    ? "ring-2 ring-secondary"
                    : "hover:border-secondary/70"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between w-full gap-1">
                <span className="text-xs font-bold">
                  {Number(cell.date.slice(-2))}
                </span>
                {cell.date === today && (
                  <span className="px-1.5 py-0.2 text-[10px] font-bold text-white rounded bg-secondary">
                    Today
                  </span>
                )}
              </div>

              <div className="w-full space-y-1">
                <span className="block text-[11px] font-semibold truncate">
                  {label}
                </span>
                {cell.leave && cell.classification !== "ON_LEAVE" && (
                  <span className="block truncate text-[10px] font-semibold">
                    {cell.leave.approvedDays}d leave
                  </span>
                )}
                {cell.attendance?.isLate && (
                  <span className="block text-[10px]">Late</span>
                )}

                {cellTasks.length > 0 && (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded max-w-full ${
                      pendingTasksCount > 0
                        ? "bg-primary/15 text-primary"
                        : "bg-success/15 text-success"
                    }`}
                  >
                    <ListTodo size={10} className="shrink-0" />
                    <span className="truncate">
                      {cellTasks.length}{" "}
                      {cellTasks.length === 1 ? "Task" : "Tasks"}
                    </span>
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 pt-3 text-xs border-t border-border text-text-secondary">
        {Object.entries(statuses).map(([key, [label, style]]) => (
          <span key={key} className={"rounded border px-2 py-1 " + style}>
            {label}
          </span>
        ))}
      </div>
    </section>
  );
}
