import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ListTodo,
} from "lucide-react";
import { WEEKDAYS, dayBadgeStyle } from "@/employee/attendance/data/attendance";
import { toIsoDate } from "@/employee/attendance/utils/calendar";

export default function AttendanceCalendar({
  calendarDays,
  selectedIso,
  tasksByDate,
  onSelect,
  today,
}) {
  const viewDate = new Date(selectedIso + "T00:00:00");
  const year = viewDate.getFullYear();
  const monthIndex = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  function changeMonth(offset) {
    const next = new Date(year, monthIndex + offset, 1);
    onSelect(toIsoDate(next.getFullYear(), next.getMonth(), 1));
  }

  return (
    <section className="min-w-0 overflow-x-auto p-6 border shadow-sm lg:col-span-8 rounded-2xl bg-card border-border space-y-5">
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
            onClick={() => changeMonth(-1)}
            aria-label="Previous month"
            className="p-2 transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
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
            onClick={() => changeMonth(1)}
            aria-label="Next month"
            className="p-2 transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Weekday Headers */}
      <div className="grid min-w-[560px] grid-cols-7 gap-2 text-center">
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
      <div className="grid min-w-[560px] grid-cols-7 gap-2">
        {calendarDays.map((cell, index) => {
          if (!cell) {
            return (
              <div
                key={`empty-${index}`}
                className="h-20 rounded-xl bg-background/40"
              />
            );
          }

          const isSelected = cell.iso === selectedIso;
          const cellTasks = tasksByDate[cell.iso] || [];
          const pendingTasksCount = cellTasks.filter((t) => !t.done).length;

          return (
            <button
              key={cell.iso}
              aria-pressed={isSelected}
              type="button"
              onClick={() => onSelect(cell.iso)}
              className={`flex flex-col items-start justify-between h-24 p-2 text-left border rounded-xl transition-all duration-150 cursor-pointer ${
                dayBadgeStyle[cell.status] ||
                "bg-background text-text-primary border-border"
              } ${
                isSelected
                  ? "ring-2 ring-primary shadow-sm"
                  : cell.isToday
                    ? "ring-2 ring-secondary"
                    : "hover:border-secondary/70"
              }`}
            >
              <div className="flex items-center justify-between w-full gap-1">
                <span className="text-xs font-bold">{cell.day}</span>
                {cell.isToday && (
                  <span className="px-1.5 py-0.2 text-[10px] font-bold text-white rounded bg-secondary">
                    Today
                  </span>
                )}
              </div>

              <div className="w-full space-y-1">
                <span className="block text-[11px] font-semibold truncate">
                  {cell.holiday
                    ? cell.holiday.name
                    : cell.leave
                      ? cell.leave.type.split(" ")[0] + " Leave"
                      : cell.status}
                </span>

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
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-success" />
          Present
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-error" />
          Leave
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-secondary" />
          Holiday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-warning" />
          Late / Pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-text-muted" />
          Weekend
        </span>
      </div>
    </section>
  );
}
