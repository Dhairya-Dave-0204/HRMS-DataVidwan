
import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "@/core/auth/useAuth";

import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  CalendarDays,
  UserCircle,
  Bell,
  LogIn,
  LogOut,
  Menu,
  ClipboardCheck,
  Megaphone,
  PartyPopper,
  ArrowUpRight,
  CheckCircle2,
  Clock,
} from "lucide-react";

const WORK_LOG_STORAGE_KEY = "hrms_demo_work_log";

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function readWorkLog() {
  try {
    const raw = localStorage.getItem(WORK_LOG_STORAGE_KEY);
    if (!raw) return { isClockedIn: false, checkInTime: null, checkOutTime: null };
    const parsed = JSON.parse(raw);
    return {
      isClockedIn: Boolean(parsed.isClockedIn),
      checkInTime: parsed.checkInTime || null,
      checkOutTime: parsed.checkOutTime || null,
    };
  } catch {
    return { isClockedIn: false, checkInTime: null, checkOutTime: null };
  }
}

const DASHBOARD_SECTIONS = [
  {
    id: "attendance",
    title: "Attendance Overview",
    metric: "96% Present",
    subtitle: "21 / 22 working days this month",
    badge: "On Track",
    icon: CalendarCheck,
    route: "/employee/attendance",
    routeLabel: "Open Attendance",
    detailsTitle: "Monthly Attendance Summary",
    items: [
      { label: "Check-in Today", value: "09:12 AM", status: "On Time" },
      { label: "Present Days", value: "21 Days", status: "Current Month" },
      { label: "Average Work Hours", value: "8h 24m", status: "Daily Avg" },
    ],
  },
  {
    id: "leave-balance",
    title: "Leave Balance",
    metric: "14 Days Left",
    subtitle: "Casual, Sick & Earned leaves",
    badge: "Available",
    icon: CalendarDays,
    route: "/employee/leaves",
    routeLabel: "Manage Leaves",
    detailsTitle: "Available Leave Breakdown",
    items: [
      { label: "Casual Leave (CL)", value: "5 Days", status: "Available" },
      { label: "Sick Leave (SL)", value: "4 Days", status: "Available" },
      { label: "Earned Leave (EL)", value: "5 Days", status: "Carry Forward" },
    ],
  },
  {
    id: "daily-report",
    title: "Daily Work Report",
    metric: "Submitted",
    subtitle: "Today's report logged at 06:05 PM",
    badge: "Completed",
    icon: ClipboardCheck,
    detailsTitle: "Daily Work Report Status",
    items: [
      { label: "Today's Status", value: "Submitted", status: "Verified" },
      { label: "Tasks Completed", value: "4 Tasks", status: "Sprint 12" },
      { label: "Monthly Streak", value: "18 Days", status: "Consistent" },
    ],
  },
  {
    id: "announcements",
    title: "Announcements",
    metric: "3 Updates",
    subtitle: "2 unread HR & team notices",
    badge: "New",
    icon: Megaphone,
    detailsTitle: "Recent Company Announcements",
    items: [
      {
        label: "Q4 Performance Reviews Open",
        value: "HR Team",
        status: "Dec 18",
      },
      {
        label: "Updated Hybrid Work Guidelines",
        value: "Operations",
        status: "Dec 14",
      },
      {
        label: "Annual Health Checkup Camp",
        value: "Wellness",
        status: "Dec 10",
      },
    ],
  },
  {
    id: "upcoming-holidays",
    title: "Upcoming Holidays",
    metric: "Dec 25",
    subtitle: "Christmas Day — in 10 days",
    badge: "Upcoming",
    icon: PartyPopper,
    detailsTitle: "Upcoming Holiday Calendar",
    items: [
      { label: "Christmas Day", value: "Dec 25, 2026", status: "Friday" },
      { label: "New Year's Day", value: "Jan 01, 2027", status: "Friday" },
      { label: "Makar Sankranti", value: "Jan 14, 2027", status: "Thursday" },
    ],
  },
];

function DashboardLayout() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [selectedSectionId, setSelectedSectionId] = useState("attendance");
  const [workLog, setWorkLog] = useState(() => readWorkLog());

  const activeSection =
    DASHBOARD_SECTIONS.find((section) => section.id === selectedSectionId) ||
    DASHBOARD_SECTIONS[0];

  const handleClockToggle = () => {
    const now = formatTime(new Date());
    const nextLog = workLog.isClockedIn
      ? {
          isClockedIn: false,
          checkInTime: workLog.checkInTime || now,
          checkOutTime: now,
        }
      : {
          isClockedIn: true,
          checkInTime: now,
          checkOutTime: null,
        };

    localStorage.setItem(WORK_LOG_STORAGE_KEY, JSON.stringify(nextLog));
    setWorkLog(nextLog);

    if (nextLog.isClockedIn) {
      toast.success(`Clocked in for work at ${now}`);
    } else {
      toast.success(`Clocked out from work at ${now}`);
    }
  };

  const sectionItems =
    activeSection.id === "attendance"
      ? [
          {
            label: "Check-in Today",
            value: workLog.checkInTime || "Not clocked in",
            status: workLog.isClockedIn ? "Active" : "Recorded",
          },
          {
            label: "Check-out Today",
            value: workLog.checkOutTime || "—",
            status: workLog.checkOutTime ? "Completed" : "Pending",
          },
          { label: "Present Days", value: "21 Days", status: "Current Month" },
        ]
      : activeSection.items;

  const menuItems = [
    {
      name: "Dashboard",
      path: "/employee/dashboard",
      icon: LayoutDashboard,
      end: true
    },
    {
      name: "Employees",
      path: "/employees",
      icon: Users
    },
    {
      name: "Attendance",
      path: "/employee/attendance",
      icon: CalendarCheck
    },
    {
      name: "Leaves",
      path: "/employee/leaves",
      icon: CalendarDays
    },
    {
      name: "Profile",
      path: "/employee/profile",
      icon: UserCircle
    }
  ];

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen bg-background">

      {/* Sidebar */}
      <aside className="sticky top-0 flex flex-col w-64 h-screen text-white shrink-0 bg-slate-900">

        <div className="p-6 border-b border-slate-700">
          <h1 className="text-2xl font-bold">
            DataVidwan
          </h1>
          <p className="text-sm text-gray-400">
            HR Management System
          </p>
        </div>

        <nav className="flex-1 p-4 space-y-2">

          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg transition ${
                    isActive
                      ? "bg-blue-600 text-white"
                      : "text-gray-300 hover:bg-slate-800"
                  }`
                }
              >
                <Icon size={20} />
                <span>{item.name}</span>
              </NavLink>
            );
          })}

        </nav>

        <div className="p-4 border-t border-slate-700">
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center w-full gap-2.5 px-4 py-3 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-error hover:bg-red-700 hover:shadow-md active:scale-95"
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>

      </aside>

      {/* Main Content */}
      <div className="flex flex-col flex-1 min-w-0">

        {/* Header */}
        <header className="flex items-center justify-between h-16 px-6 border-b shadow-sm bg-surface border-border">

          <div className="flex items-center gap-3">
            <Menu size={22} className="text-text-secondary" />
            <h2 className="text-lg font-semibold text-text-primary">
              DataVidwan HRMS
            </h2>
          </div>

          <div className="flex items-center gap-4">

            <button aria-label="Notifications" className="text-text-secondary hover:text-text-primary">
              <Bell size={21} />
            </button>

            <button
              type="button"
              onClick={() => navigate("/employee/profile")}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl transition-all duration-200 cursor-pointer hover:bg-accent-background text-text-primary active:scale-95"
              title="Open Profile"
            >
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.name || "Profile"}
                  className="object-cover rounded-full w-7 h-7 border border-secondary/40"
                />
              ) : (
                <UserCircle size={26} />
              )}
              <span className="text-sm font-medium">
                {user?.name || "Demo User"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-lg shadow-sm cursor-pointer bg-error hover:bg-red-700 hover:shadow-md active:scale-95"
            >
              <LogOut size={16} />
              <span>Logout</span>
            </button>

          </div>
        </header>

        {/* Dashboard Content */}
        <main className="flex-1 p-6 overflow-y-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-text-primary">
                Employee Overview
              </h3>
              <p className="text-sm text-text-secondary">
                Select a quick card below to inspect your status and updates.
              </p>
            </div>

            {/* Quick Action Buttons: Mark Attendance + Work In/Out */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/employee/attendance")}
                className="group inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white rounded-xl bg-primary shadow-sm transition-all duration-300 ease-out cursor-pointer hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-lg active:scale-95"
              >
                <CalendarCheck
                  size={18}
                  className="transition-transform duration-300 group-hover:scale-110"
                />
                <span>Mark Attendance</span>
                <ArrowUpRight
                  size={16}
                  className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </button>

              <button
                type="button"
                onClick={handleClockToggle}
                className={`group inline-flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-white rounded-xl shadow-sm transition-all duration-300 ease-out cursor-pointer hover:-translate-y-0.5 hover:shadow-lg active:scale-95 ${
                  workLog.isClockedIn
                    ? "bg-warning hover:opacity-95"
                    : "bg-secondary hover:bg-secondary-hover"
                }`}
              >
                <span className="relative flex w-2.5 h-2.5">
                  {workLog.isClockedIn && (
                    <span className="absolute inline-flex w-full h-full bg-white rounded-full opacity-75 animate-ping" />
                  )}
                  <span className="relative inline-flex w-2.5 h-2.5 bg-white rounded-full" />
                </span>
                {workLog.isClockedIn ? (
                  <>
                    <LogOut
                      size={18}
                      className="transition-transform duration-300 group-hover:translate-x-0.5"
                    />
                    <span>Clock Out (In: {workLog.checkInTime})</span>
                  </>
                ) : (
                  <>
                    <LogIn
                      size={18}
                      className="transition-transform duration-300 group-hover:translate-x-0.5"
                    />
                    <span>
                      {workLog.checkOutTime
                        ? `Clock In (Last Out: ${workLog.checkOutTime})`
                        : "Clock In for Work"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 5 Interactive Dashboard Buttons */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {DASHBOARD_SECTIONS.map((section) => {
              const Icon = section.icon;
              const isSelected = section.id === activeSection.id;

              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setSelectedSectionId(section.id)}
                  aria-pressed={isSelected}
                  className={`group relative overflow-hidden text-left p-5 rounded-2xl border transition-all duration-300 ease-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary active:scale-[0.98] hover:-translate-y-1.5 hover:shadow-xl ${
                    isSelected
                      ? "bg-accent-background/70 border-secondary ring-2 ring-secondary/20 shadow-lg"
                      : "bg-card border-border shadow-sm hover:border-secondary/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <div
                      className={`flex items-center justify-center w-11 h-11 rounded-xl transition-all duration-300 group-hover:scale-110 group-hover:rotate-3 ${
                        isSelected
                          ? "bg-secondary text-white shadow-md"
                          : "bg-accent-background text-secondary group-hover:bg-secondary group-hover:text-white"
                      }`}
                    >
                      <Icon size={21} />
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full transition-colors duration-300 ${
                        isSelected
                          ? "bg-secondary text-white"
                          : "bg-background text-text-secondary group-hover:bg-secondary/15 group-hover:text-secondary"
                      }`}
                    >
                      {section.badge}
                      <ArrowUpRight
                        size={13}
                        className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      />
                    </span>
                  </div>

                  <p className="text-xs font-semibold tracking-wide uppercase text-text-secondary">
                    {section.title}
                  </p>
                  <p className="mt-1 text-xl font-bold text-text-primary">
                    {section.metric}
                  </p>
                  <p className="mt-1 text-xs text-text-muted line-clamp-1">
                    {section.subtitle}
                  </p>

                  {/* Animated bottom accent bar */}
                  <span
                    className={`absolute bottom-0 left-0 h-1 w-full bg-secondary transition-transform duration-300 origin-left ${
                      isSelected
                        ? "scale-x-100"
                        : "scale-x-0 group-hover:scale-x-100"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Selected Section Details Panel */}
          <section className="p-6 transition-all duration-300 border shadow-sm rounded-2xl bg-card border-border">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-accent-background text-secondary">
                  <activeSection.icon size={20} />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-text-primary">
                    {activeSection.detailsTitle}
                  </h4>
                  <p className="text-xs text-text-secondary">
                    {activeSection.subtitle}
                  </p>
                </div>
              </div>

              {activeSection.route && (
                <button
                  type="button"
                  onClick={() => navigate(activeSection.route)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-lg shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
                >
                  {activeSection.routeLabel}
                  <ArrowUpRight size={16} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {sectionItems.map((item) => (
                <div
                  key={item.label}
                  className="p-4 transition-all duration-200 border rounded-xl bg-background border-border hover:border-secondary/50 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-text-secondary">
                      {item.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-secondary">
                      {activeSection.id === "upcoming-holidays" ? (
                        <Clock size={12} />
                      ) : (
                        <CheckCircle2 size={12} />
                      )}
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-2 text-base font-bold text-text-primary">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </main>

      </div>
    </div>
  );
}

export default DashboardLayout;
