import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  Bell,
  CalendarCheck,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Square,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/core/auth/useAuth";

const CALENDAR_TASKS_KEY = "hrms_demo_calendar_tasks";
const TASK_POPUP_SHOWN_KEY = "hrms_today_task_popup_shown";
const EMPLOYEE_NOTIFICATIONS_KEY = "hrms_demo_employee_notifications";

function getOffsetIsoDate(offsetDays = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function readUnreadAnnouncementCount() {
  const allIds = ["ann-001", "ann-002", "ann-003", "ann-004", "ann-005"];
  const defaultRead = ["ann-003", "ann-004", "ann-005"];
  try {
    const raw = localStorage.getItem("hrms_demo_read_announcements");
    const readIds = raw ? JSON.parse(raw) : defaultRead;
    if (!Array.isArray(readIds)) return 2;
    return allIds.filter((id) => !readIds.includes(id)).length;
  } catch {
    return 2;
  }
}

function readReminderTaskGroups(yesterdayIso, todayIso, tomorrowIso) {
  const defaultToday = [
    { id: "task-1", title: "Review Sprint 12 tasks", done: false },
    { id: "task-2", title: "Submit daily work report", done: true },
  ];

  let taskMap = {};
  let hasStored = false;
  try {
    const raw = localStorage.getItem(CALENDAR_TASKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        taskMap = parsed;
        hasStored = true;
      }
    }
  } catch {
    taskMap = {};
  }

  const yesterdayTasks = Array.isArray(taskMap[yesterdayIso])
    ? taskMap[yesterdayIso].filter((t) => !t.done)
    : [];
  const todayTasks = hasStored
    ? Array.isArray(taskMap[todayIso])
      ? taskMap[todayIso]
      : []
    : defaultToday;
  const tomorrowTasks = Array.isArray(taskMap[tomorrowIso])
    ? taskMap[tomorrowIso]
    : [];

  return {
    yesterday: yesterdayTasks,
    today: todayTasks,
    tomorrow: tomorrowTasks,
  };
}

function readDirectNotifications() {
  try {
    const raw = localStorage.getItem(EMPLOYEE_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const MENU_ITEMS = [
  {
    name: "Dashboard",
    path: "/employee/dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  {
    name: "Employees",
    path: "/employee/employees",
    icon: Users,
  },
  {
    name: "Attendance",
    path: "/employee/attendance",
    icon: CalendarCheck,
  },
  {
    name: "Leaves",
    path: "/employee/leaves",
    icon: CalendarDays,
  },
  {
    name: "Daily Work",
    path: "/employee/daily-work-report",
    icon: ClipboardCheck,
  },
  {
    name: "Profile",
    path: "/employee/profile",
    icon: UserCircle,
  },
];

function DashboardLayout() {
  const navigate = useNavigate();
  useLocation();
  const { logout } = useAuth();

  const yesterdayIso = getOffsetIsoDate(-1);
  const todayIso = getOffsetIsoDate(0);
  const tomorrowIso = getOffsetIsoDate(1);

  const [reminderGroups, setReminderGroups] = useState(() =>
    readReminderTaskGroups(yesterdayIso, todayIso, tomorrowIso),
  );
  const [directNotifications, setDirectNotifications] = useState(() =>
    readDirectNotifications(),
  );
  const [showTaskPopup, setShowTaskPopup] = useState(() => {
    const groups = readReminderTaskGroups(yesterdayIso, todayIso, tomorrowIso);
    const incompleteCount =
      groups.yesterday.filter((t) => !t.done).length +
      groups.today.filter((t) => !t.done).length +
      groups.tomorrow.filter((t) => !t.done).length;
    const alreadyShown = sessionStorage.getItem(TASK_POPUP_SHOWN_KEY) === "true";
    return incompleteCount > 0 && !alreadyShown;
  });
  const [showNotifications, setShowNotifications] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const unreadAnnouncements = readUnreadAnnouncementCount();

  // Keep notification bar lists synchronized with latest localStorage updates
  const latestReminderGroups = showNotifications
    ? readReminderTaskGroups(yesterdayIso, todayIso, tomorrowIso)
    : reminderGroups;
  const latestDirectNotifications = showNotifications
    ? readDirectNotifications()
    : directNotifications;

  const handleLogout = () => {
    sessionStorage.removeItem(TASK_POPUP_SHOWN_KEY);
    logout();
    navigate("/login", { replace: true });
  };

  const dismissTaskPopup = () => {
    sessionStorage.setItem(TASK_POPUP_SHOWN_KEY, "true");
    setShowTaskPopup(false);
  };

  const handleToggleReminderTask = (groupKey, dateIso, taskId) => {
    const sourceGroups = showNotifications
      ? latestReminderGroups
      : reminderGroups;
    const nextGroupTasks = sourceGroups[groupKey].map((task) =>
      task.id === taskId ? { ...task, done: !task.done } : task,
    );
    setReminderGroups({
      ...sourceGroups,
      [groupKey]: nextGroupTasks,
    });

    try {
      const raw = localStorage.getItem(CALENDAR_TASKS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const map = parsed && typeof parsed === "object" ? parsed : {};
      const existingForDate = Array.isArray(map[dateIso]) ? map[dateIso] : [];
      if (existingForDate.length > 0) {
        map[dateIso] = existingForDate.map((task) =>
          task.id === taskId ? { ...task, done: !task.done } : task,
        );
      } else {
        map[dateIso] = nextGroupTasks;
      }
      localStorage.setItem(CALENDAR_TASKS_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  };

  const handleMarkDirectNotificationRead = (id) => {
    const next = latestDirectNotifications.map((item) =>
      item.id === id ? { ...item, read: true } : item,
    );
    setDirectNotifications(next);
    localStorage.setItem(EMPLOYEE_NOTIFICATIONS_KEY, JSON.stringify(next));
  };

  const activeGroups = showNotifications ? latestReminderGroups : reminderGroups;
  const activeDirectList = showNotifications
    ? latestDirectNotifications
    : directNotifications;

  const reminderSections = [
    {
      key: "yesterday",
      title: `Previous Day (${yesterdayIso})`,
      badge: "Previous Day",
      badgeClass: "bg-warning/15 text-warning",
      dateIso: yesterdayIso,
      tasks: activeGroups.yesterday,
    },
    {
      key: "today",
      title: `Today (${todayIso})`,
      badge: "Today",
      badgeClass: "bg-accent-background text-secondary",
      dateIso: todayIso,
      tasks: activeGroups.today,
    },
    {
      key: "tomorrow",
      title: `Tomorrow (${tomorrowIso})`,
      badge: "Next Day",
      badgeClass: "bg-info/15 text-info",
      dateIso: tomorrowIso,
      tasks: activeGroups.tomorrow,
    },
  ].filter((section) => section.tasks.length > 0);

  const totalReminderTasks = reminderSections.reduce(
    (sum, section) => sum + section.tasks.length,
    0,
  );
  const pendingReminderTasks = reminderSections.reduce(
    (sum, section) => sum + section.tasks.filter((t) => !t.done).length,
    0,
  );
  const unreadDirectNotifications = activeDirectList.filter(
    (item) => !item.read,
  ).length;
  const totalNotificationCount =
    unreadAnnouncements + pendingReminderTasks + unreadDirectNotifications;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Mobile & Tablet Backdrop */}
      {isSidebarOpen && (
        <div
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      {/* Fixed Sidebar (Desktop) / Left Slide-in Drawer (Mobile & Tablet) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col w-64 h-full shrink-0 bg-surface text-text-primary border-r border-border transform transition-transform duration-300 ease-in-out lg:static lg:z-30 lg:translate-x-0 ${
          isSidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        <div className="flex items-start justify-between gap-2 p-6 border-b border-border">
          <div>
            <h1 className="text-2xl font-bold text-primary">DataVidwan</h1>
            <p className="text-sm text-text-secondary">HR Management System</p>
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 transition-colors rounded-lg cursor-pointer lg:hidden text-text-secondary hover:text-text-primary hover:bg-background"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                onClick={() => setIsSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg transition ${
                    isActive
                      ? "bg-secondary text-white shadow-sm"
                      : "text-text-secondary hover:bg-background hover:text-text-primary"
                  }`
                }
              >
                <Icon size={20} />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border">
          <button
            type="button"
            onClick={() => {
              setIsSidebarOpen(false);
              handleLogout();
            }}
            className="flex items-center justify-center w-full gap-2.5 px-4 py-3 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-error hover:bg-red-700 hover:shadow-md active:scale-95"
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden">
        {/* Fixed Top Header */}
        <header className="z-20 flex items-center justify-between h-16 px-4 border-b shadow-sm sm:px-6 shrink-0 bg-surface border-border">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={isSidebarOpen}
              className="p-2 transition-colors rounded-xl cursor-pointer lg:hidden text-text-secondary hover:text-text-primary hover:bg-background"
            >
              <Menu size={22} />
            </button>
          </div>

          <div className="flex items-center gap-4">
            {/* Notification Bell + Dropdown */}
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
                <div className="absolute right-0 z-40 p-4 mt-2 border shadow-2xl w-72 sm:w-96 rounded-2xl bg-card border-border space-y-3">
                  <div className="flex items-center justify-between pb-2.5 border-b border-border">
                    <div>
                      <h4 className="text-sm font-bold text-text-primary">
                        Notifications
                      </h4>
                      <p className="text-[11px] text-text-secondary">
                        {pendingReminderTasks} task{" "}
                        {pendingReminderTasks === 1 ? "reminder" : "reminders"} •{" "}
                        {unreadDirectNotifications} direct •{" "}
                        {unreadAnnouncements} announcements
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
                    {reminderSections.length === 0 ? (
                      <p className="py-2 text-xs text-text-muted">
                        No scheduled task reminders.
                      </p>
                    ) : (
                      reminderSections.map((section) => (
                        <div
                          key={`notif-${section.key}`}
                          className="space-y-1.5"
                        >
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
                                    <Square
                                      size={15}
                                      className="text-text-muted shrink-0"
                                    />
                                  )}
                                  <span
                                    className={`text-xs font-medium truncate ${task.done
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
                    )}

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
                        onClick={() => {
                          setShowNotifications(false);
                          navigate("/employee/announcements");
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer text-secondary hover:text-secondary-hover"
                      >
                        <span>View</span>
                        <ArrowUpRight size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotifications(false);
                        navigate("/employee/attendance");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer text-secondary hover:text-secondary-hover"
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
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Page Content */}
        <main className="flex-1 min-h-0 p-4 overflow-y-auto sm:p-6">
          <Outlet />
        </main>
      </div>

      {/* Pop-up for Scheduled Tasks on Login */}
      {showTaskPopup && (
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
                    You have {pendingReminderTasks} pending of{" "}
                    {totalReminderTasks}{" "}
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
                            <Square
                              size={17}
                              className="text-text-muted shrink-0"
                            />
                          )}
                          <span
                            className={`text-sm font-medium ${task.done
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
                onClick={() => {
                  dismissTaskPopup();
                  navigate("/employee/attendance");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
              >
                <span>Open Calendar</span>
                <ArrowUpRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DashboardLayout;
