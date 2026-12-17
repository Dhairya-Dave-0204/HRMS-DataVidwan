import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  ArrowUpRight,
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarCheck,
  CalendarOff,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListTodo,
  LogIn,
  LogOut,
  PartyPopper,
  Plus,
  Square,
  Trash2,
  X,
} from "lucide-react";

const WORK_LOG_STORAGE_KEY = "hrms_demo_work_log";
const LEAVE_REQUESTS_KEY = "hrms_demo_leave_requests";
const CALENDAR_TASKS_KEY = "hrms_demo_calendar_tasks";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const HOLIDAYS_MAP = {
  "2026-01-01": { name: "New Year's Day", type: "National Holiday" },
  "2026-01-14": { name: "Makar Sankranti", type: "Festival" },
  "2026-01-26": { name: "Republic Day", type: "National Holiday" },
  "2026-03-04": { name: "Holi", type: "Festival" },
  "2026-04-03": { name: "Good Friday", type: "Optional" },
  "2026-05-01": { name: "Labour Day", type: "National Holiday" },
  "2026-08-15": { name: "Independence Day", type: "National Holiday" },
  "2026-09-14": { name: "Ganesh Chaturthi", type: "Festival" },
  "2026-10-02": { name: "Gandhi Jayanti", type: "National Holiday" },
  "2026-10-20": { name: "Dussehra", type: "Festival" },
  "2026-11-08": { name: "Diwali", type: "Festival" },
  "2026-11-24": { name: "Guru Nanak Jayanti", type: "Optional" },
  "2026-12-25": { name: "Christmas Day", type: "National Holiday" },
  "2026-12-31": { name: "Year-End Company Off", type: "Optional" },
  "2027-01-01": { name: "New Year's Day", type: "National Holiday" },
  "2027-01-14": { name: "Makar Sankranti", type: "Festival" },
};

const UPCOMING_HOLIDAYS = [
  { date: "2026-12-25", label: "Dec 25, 2026", day: "Friday", name: "Christmas Day" },
  { date: "2026-12-31", label: "Dec 31, 2026", day: "Thursday", name: "Year-End Company Off" },
  { date: "2027-01-01", label: "Jan 01, 2027", day: "Friday", name: "New Year's Day" },
  { date: "2027-01-14", label: "Jan 14, 2027", day: "Thursday", name: "Makar Sankranti" },
];

const SAMPLE_LEAVES = [
  {
    fromDate: "2026-12-08",
    toDate: "2026-12-09",
    type: "Casual Leave (CL)",
    reason: "Personal work",
    status: "Approved",
  },
  {
    fromDate: "2026-11-12",
    toDate: "2026-11-13",
    type: "Casual Leave (CL)",
    reason: "Family function",
    status: "Approved",
  },
  {
    fromDate: "2026-10-05",
    toDate: "2026-10-05",
    type: "Sick Leave (SL)",
    reason: "Fever & rest",
    status: "Approved",
  },
];

const LATE_DATES = new Set(["2026-12-04", "2026-11-19"]);

function toIsoDate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function getTodayIso() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function readWorkLog(todayIso) {
  const empty = {
    date: todayIso,
    isClockedIn: false,
    checkInTime: null,
    checkOutTime: null,
  };
  try {
    const raw = localStorage.getItem(WORK_LOG_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (parsed.date && parsed.date !== todayIso) {
      return empty;
    }
    return {
      date: parsed.date || todayIso,
      isClockedIn: Boolean(parsed.isClockedIn),
      checkInTime: parsed.checkInTime || null,
      checkOutTime: parsed.checkOutTime || null,
    };
  } catch {
    return empty;
  }
}

function readLeaveDateMap() {
  const map = {};
  let stored = [];
  try {
    const raw = localStorage.getItem(LEAVE_REQUESTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) stored = parsed;
    }
  } catch {
    stored = [];
  }

  const allLeaves = [...SAMPLE_LEAVES, ...stored];
  allLeaves.forEach((leave) => {
    if (!leave?.fromDate || !leave?.toDate) return;
    const start = new Date(`${leave.fromDate}T00:00:00`);
    const end = new Date(`${leave.toDate}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;

    for (
      let cur = new Date(start);
      cur <= end;
      cur.setDate(cur.getDate() + 1)
    ) {
      const iso = toIsoDate(cur.getFullYear(), cur.getMonth(), cur.getDate());
      map[iso] = {
        type: leave.type || "Leave",
        reason: leave.reason || "Leave",
        status: leave.status || "Approved",
      };
    }
  });

  return map;
}

function readCalendarTasks(todayIso) {
  const defaults = {
    [todayIso]: [
      { id: "task-1", title: "Review Sprint 12 tasks", done: false },
      { id: "task-2", title: "Submit daily work report", done: true },
    ],
  };

  try {
    const raw = localStorage.getItem(CALENDAR_TASKS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : defaults;
  } catch {
    return defaults;
  }
}

export default function Attendance() {
  const navigate = useNavigate();
  const todayIso = useMemo(() => getTodayIso(), []);
  const todayDateObj = useMemo(() => new Date(`${todayIso}T00:00:00`), [todayIso]);

  const [viewDate, setViewDate] = useState(
    () => new Date(todayDateObj.getFullYear(), todayDateObj.getMonth(), 1),
  );
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [workLog, setWorkLog] = useState(() => readWorkLog(todayIso));
  const [tasksByDate, setTasksByDate] = useState(() =>
    readCalendarTasks(todayIso),
  );
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [showEarlyClockOutModal, setShowEarlyClockOutModal] = useState(false);
  const [earlyClockOutTime, setEarlyClockOutTime] = useState("");
  const leaveDateMap = useMemo(() => readLeaveDateMap(), []);

  const year = viewDate.getFullYear();
  const monthIndex = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const hasClockedInToday = Boolean(workLog.checkInTime);
  const hasClockedOutToday = Boolean(workLog.checkOutTime);
  const canClockIn = !workLog.isClockedIn && !hasClockedInToday;
  const canClockOut = workLog.isClockedIn && !hasClockedOutToday;

  const handleClockIn = () => {
    if (!canClockIn) return;
    const now = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const nextLog = {
      date: todayIso,
      isClockedIn: true,
      checkInTime: now,
      checkOutTime: null,
    };
    localStorage.setItem(WORK_LOG_STORAGE_KEY, JSON.stringify(nextLog));
    setWorkLog(nextLog);
    toast.success(`Attendance marked — Clocked in at ${now}`);
  };

  const completeClockOut = (timeLabel) => {
    const nextLog = {
      date: todayIso,
      isClockedIn: false,
      checkInTime: workLog.checkInTime || timeLabel,
      checkOutTime: timeLabel,
    };
    localStorage.setItem(WORK_LOG_STORAGE_KEY, JSON.stringify(nextLog));
    setWorkLog(nextLog);
    setShowEarlyClockOutModal(false);
    toast.success(`Clocked out at ${timeLabel}`);
  };

  const handleClockOut = () => {
    if (!canClockOut) return;
    const nowDate = new Date();
    const formattedNow = nowDate.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    if (nowDate.getHours() < 17) {
      setEarlyClockOutTime(formattedNow);
      setShowEarlyClockOutModal(true);
      return;
    }

    completeClockOut(formattedNow);
  };

  const calendarDays = useMemo(() => {
    const firstWeekday = new Date(year, monthIndex, 1).getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toIsoDate(year, monthIndex, day);
      const weekday = new Date(year, monthIndex, day).getDay();
      const isWeekend = weekday === 0 || weekday === 6;
      const holiday = HOLIDAYS_MAP[iso] || null;
      const leave = leaveDateMap[iso] || null;
      const isToday = iso === todayIso;
      const isFuture = iso > todayIso;

      let status = "Upcoming";
      let checkIn = "—";
      let checkOut = "—";

      if (holiday) {
        status = "Holiday";
      } else if (leave) {
        status = "Leave";
      } else if (isWeekend) {
        status = "Weekend";
      } else if (isToday) {
        if (workLog.isClockedIn || workLog.checkInTime) {
          status = "Present";
          checkIn = workLog.checkInTime || "09:12 AM";
          checkOut = workLog.isClockedIn ? "Active" : workLog.checkOutTime || "—";
        } else {
          status = "Pending";
        }
      } else if (!isFuture) {
        if (LATE_DATES.has(iso)) {
          status = "Late";
          checkIn = "10:15 AM";
          checkOut = "06:30 PM";
        } else {
          status = "Present";
          checkIn = "09:08 AM";
          checkOut = "06:10 PM";
        }
      }

      cells.push({
        day,
        iso,
        status,
        holiday,
        leave,
        isToday,
        checkIn,
        checkOut,
      });
    }

    return cells;
  }, [year, monthIndex, leaveDateMap, todayIso, workLog]);

  const monthStats = useMemo(() => {
    const validDays = calendarDays.filter(Boolean);
    const present = validDays.filter(
      (d) => d.status === "Present" || d.status === "Late",
    ).length;
    const leaves = validDays.filter((d) => d.status === "Leave").length;
    const holidays = validDays.filter((d) => d.status === "Holiday").length;
    const workingPassed = validDays.filter(
      (d) =>
        d.status === "Present" ||
        d.status === "Late" ||
        d.status === "Leave",
    ).length;
    const rate =
      workingPassed > 0 ? Math.round((present / workingPassed) * 100) : 100;

    return { present, leaves, holidays, rate };
  }, [calendarDays]);

  const selectedDayDetails = useMemo(() => {
    const inCurrentView = calendarDays.find(
      (cell) => cell && cell.iso === selectedIso,
    );
    if (inCurrentView) return inCurrentView;

    const holiday = HOLIDAYS_MAP[selectedIso] || null;
    const leave = leaveDateMap[selectedIso] || null;
    return {
      iso: selectedIso,
      status: holiday ? "Holiday" : leave ? "Leave" : "Selected",
      holiday,
      leave,
      checkIn: "—",
      checkOut: "—",
    };
  }, [calendarDays, selectedIso, leaveDateMap]);

  const goToPrevMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const goToCurrentMonth = () => {
    setViewDate(new Date(todayDateObj.getFullYear(), todayDateObj.getMonth(), 1));
    setSelectedIso(todayIso);
  };

  const persistTasks = (nextTasksByDate) => {
    setTasksByDate(nextTasksByDate);
    localStorage.setItem(CALENDAR_TASKS_KEY, JSON.stringify(nextTasksByDate));
  };

  const handleAddTask = (e) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) {
      toast.error("Please enter a task.");
      return;
    }

    const existing = tasksByDate[selectedIso] || [];
    const nextList = [
      ...existing,
      { id: `task-${Date.now()}`, title: trimmed, done: false },
    ];
    persistTasks({ ...tasksByDate, [selectedIso]: nextList });
    setNewTaskTitle("");
    toast.success(`Task added for ${selectedIso}`);
  };

  const handleToggleTask = (taskId) => {
    const existing = tasksByDate[selectedIso] || [];
    const nextList = existing.map((task) =>
      task.id === taskId ? { ...task, done: !task.done } : task,
    );
    persistTasks({ ...tasksByDate, [selectedIso]: nextList });
  };

  const handleDeleteTask = (taskId) => {
    const existing = tasksByDate[selectedIso] || [];
    const nextList = existing.filter((task) => task.id !== taskId);
    const nextMap = { ...tasksByDate };
    if (nextList.length === 0) {
      delete nextMap[selectedIso];
    } else {
      nextMap[selectedIso] = nextList;
    }
    persistTasks(nextMap);
    toast.success("Task removed.");
  };

  const selectedDateTasks = tasksByDate[selectedIso] || [];

  const dayBadgeStyle = {
    Present: "bg-success/15 text-success border-success/30",
    Late: "bg-warning/15 text-warning border-warning/30",
    Leave: "bg-error/15 text-error border-error/30",
    Holiday: "bg-accent-background text-secondary border-secondary/40",
    Weekend: "bg-background text-text-muted border-border",
    Pending: "bg-warning/15 text-warning border-warning/30",
    Upcoming: "bg-background text-text-secondary border-border",
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Attendance &amp; Monthly Calendar
          </h1>
          <p className="text-sm text-text-secondary">
            Track daily attendance, view approved leaves on the calendar, and
            check upcoming holidays.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/employee/dashboard")}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {/* Month Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Present Days
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {monthStats.present}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-success/15 text-success">
            <CalendarCheck size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Leave Days
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {monthStats.leaves}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-error/15 text-error">
            <CalendarOff size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Holidays in Month
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {monthStats.holidays}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-accent-background text-secondary">
            <PartyPopper size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Attendance Rate
            </p>
            <p className="mt-1 text-2xl font-bold text-secondary">
              {monthStats.rate}%
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-primary/10 text-primary">
            <Clock size={21} />
          </div>
        </div>
      </div>

      {/* Calendar + Upcoming Holidays & Selected Day */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Calendar */}
        <section className="p-6 border shadow-sm lg:col-span-8 rounded-2xl bg-card border-border space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-accent-background text-secondary">
                <CalendarIcon size={18} />
              </div>
              <h2 className="text-lg font-bold text-text-primary">
                {monthLabel}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goToPrevMonth}
                aria-label="Previous month"
                className="p-2 transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={goToCurrentMonth}
                className="px-3 py-1.5 text-xs font-semibold transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goToNextMonth}
                aria-label="Next month"
                className="p-2 transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-2 text-center">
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
          <div className="grid grid-cols-7 gap-2">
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
                  type="button"
                  onClick={() => setSelectedIso(cell.iso)}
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

        {/* Right Side: Selected Day Info + Upcoming Holidays */}
        <div className="space-y-6 lg:col-span-4">
          {/* Selected Day Details */}
          <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-3">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                  Selected Date
                </p>
                <h3 className="text-base font-bold text-text-primary">
                  {selectedDayDetails.iso}
                </h3>
              </div>
              <span
                className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                  dayBadgeStyle[selectedDayDetails.status] ||
                  "bg-background text-text-secondary border-border"
                }`}
              >
                {selectedDayDetails.status}
              </span>
            </div>

            {selectedDayDetails.holiday ? (
              <div className="p-3.5 border rounded-xl bg-accent-background/60 border-secondary/30">
                <p className="text-xs font-semibold text-secondary">
                  {selectedDayDetails.holiday.type}
                </p>
                <p className="mt-1 text-sm font-bold text-text-primary">
                  {selectedDayDetails.holiday.name}
                </p>
              </div>
            ) : selectedDayDetails.leave ? (
              <div className="p-3.5 border rounded-xl bg-error/10 border-error/25">
                <p className="text-xs font-semibold text-error">
                  {selectedDayDetails.leave.type} (
                  {selectedDayDetails.leave.status})
                </p>
                <p className="mt-1 text-sm font-medium text-text-primary">
                  Reason: {selectedDayDetails.leave.reason}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 border rounded-xl bg-background border-border">
                  <p className="text-[11px] font-medium text-text-secondary">
                    Clock In
                  </p>
                  <p className="mt-1 text-sm font-bold text-text-primary">
                    {selectedDayDetails.checkIn}
                  </p>
                </div>
                <div className="p-3 border rounded-xl bg-background border-border">
                  <p className="text-[11px] font-medium text-text-secondary">
                    Clock Out
                  </p>
                  <p className="mt-1 text-sm font-bold text-text-primary">
                    {selectedDayDetails.checkOut}
                  </p>
                </div>
              </div>
            )}

            {/* Separate Clock In & Clock Out Controls (1 time per day, Above Tasks) */}
            <div className="space-y-2 pt-3 border-t border-border">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleClockIn}
                  disabled={!canClockIn}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-secondary disabled:hover:shadow-sm disabled:active:scale-100"
                >
                  <LogIn size={15} />
                  <span>
                    {hasClockedInToday
                      ? `In (${workLog.checkInTime})`
                      : "Clock In"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleClockOut}
                  disabled={!canClockOut}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm bg-warning hover:opacity-95 hover:shadow-md active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:opacity-45 disabled:hover:shadow-sm disabled:active:scale-100"
                >
                  <LogOut size={15} />
                  <span>
                    {hasClockedOutToday
                      ? `Out (${workLog.checkOutTime})`
                      : "Clock Out"}
                  </span>
                </button>
              </div>

              {hasClockedInToday && hasClockedOutToday && (
                <p className="text-[11px] font-medium text-center text-text-muted">
                  Today&apos;s Clock In &amp; Clock Out completed (1 time per
                  day).
                </p>
              )}
            </div>

            {/* Tasks for Selected Date */}
            <div className="pt-3 mt-3 space-y-3 border-t border-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ListTodo size={15} className="text-secondary" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-text-primary">
                    Tasks
                  </h4>
                </div>
                <span className="text-[11px] font-semibold text-text-muted">
                  {selectedDateTasks.filter((t) => t.done).length}/
                  {selectedDateTasks.length} Done
                </span>
              </div>

              <form onSubmit={handleAddTask} className="flex gap-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder={`Add task for ${selectedDayDetails.iso}...`}
                  className="flex-1 min-w-0 px-3 py-2 text-xs border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white transition-all duration-150 rounded-xl shadow-sm cursor-pointer shrink-0 bg-secondary hover:bg-secondary-hover active:scale-95"
                >
                  <Plus size={14} />
                  <span>Add</span>
                </button>
              </form>

              {selectedDateTasks.length === 0 ? (
                <p className="py-2 text-xs text-center text-text-muted">
                  No tasks added for this date yet.
                </p>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedDateTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-2 p-2.5 border rounded-xl bg-background border-border"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTask(task.id)}
                        className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                      >
                        {task.done ? (
                          <CheckSquare
                            size={16}
                            className="text-secondary shrink-0"
                          />
                        ) : (
                          <Square
                            size={16}
                            className="text-text-muted shrink-0"
                          />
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

                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task.id)}
                        aria-label={`Remove ${task.title}`}
                        className="p-1 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-error hover:bg-error/10 shrink-0"
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Upcoming Holidays */}
          <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <PartyPopper size={18} className="text-secondary" />
                <h3 className="text-base font-bold text-text-primary">
                  Upcoming Holidays
                </h3>
              </div>

              <button
                type="button"
                onClick={() => navigate("/employee/holidays")}
                className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer text-secondary hover:text-secondary-hover"
              >
                <span>All 2026</span>
                <ArrowUpRight size={14} />
              </button>
            </div>

            <div className="space-y-2.5">
              {UPCOMING_HOLIDAYS.map((holiday) => (
                <button
                  key={holiday.date}
                  type="button"
                  onClick={() => {
                    const target = new Date(`${holiday.date}T00:00:00`);
                    setViewDate(
                      new Date(target.getFullYear(), target.getMonth(), 1),
                    );
                    setSelectedIso(holiday.date);
                  }}
                  className="flex items-center justify-between w-full p-3 text-left transition-all duration-150 border rounded-xl cursor-pointer bg-background border-border hover:border-secondary/60"
                >
                  <div>
                    <p className="text-sm font-semibold text-text-primary">
                      {holiday.name}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {holiday.label}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
                    {holiday.day}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Early Clock-Out Confirmation Modal (Before 5:00 PM) */}
      {showEarlyClockOutModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="early-clockout-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md p-6 border shadow-2xl rounded-2xl bg-card border-border space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-warning/15 text-warning shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3
                    id="early-clockout-title"
                    className="text-base font-bold text-text-primary"
                  >
                    Early Clock Out Confirmation
                  </h3>
                  <p className="text-xs text-text-secondary">
                    Current time is {earlyClockOutTime} (before 5:00 PM)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowEarlyClockOutModal(false)}
                aria-label="Close confirmation dialog"
                className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-text-primary hover:bg-background"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-text-secondary">
              You are attempting to clock out before <strong>5:00 PM</strong>.
              Clock Out can only be done once per day. Are you sure you want to
              confirm Clock Out now?
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowEarlyClockOutModal(false)}
                className="px-4 py-2 text-sm font-semibold transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => completeClockOut(earlyClockOutTime)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-warning hover:opacity-95 hover:shadow-md active:scale-95"
              >
                <LogOut size={15} />
                <span>Confirm Clock Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
