import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Megaphone,
  PartyPopper,
} from "lucide-react";

const WORK_LOG_STORAGE_KEY = "hrms_demo_work_log";

function getTodayIsoDate() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function readWorkLog(todayIso) {
  const empty = { isClockedIn: false, checkInTime: null, checkOutTime: null };
  try {
    const raw = localStorage.getItem(WORK_LOG_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (parsed.date && parsed.date !== todayIso) {
      return empty;
    }
    return {
      isClockedIn: Boolean(parsed.isClockedIn),
      checkInTime: parsed.checkInTime || null,
      checkOutTime: parsed.checkOutTime || null,
    };
  } catch {
    return empty;
  }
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

function readDailyReportSummary(todayIso) {
  try {
    const raw = localStorage.getItem("hrms_demo_daily_reports");
    if (!raw) {
      return { total: 2, latestTime: "06:05 PM", submittedToday: false };
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return { total: 0, latestTime: "—", submittedToday: false };
    }
    const todayReport = parsed.find((r) => r.date === todayIso);
    return {
      total: parsed.length,
      latestTime: todayReport?.submittedAt || parsed[0]?.submittedAt || "—",
      submittedToday: Boolean(todayReport),
    };
  } catch {
    return { total: 2, latestTime: "06:05 PM", submittedToday: false };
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
    route: "/employee/daily-work-report",
    routeLabel: "Submit / View Report",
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
    metric: "5 Notices",
    subtitle: "2 unread HR & team notices",
    badge: "New",
    icon: Megaphone,
    route: "/employee/announcements",
    routeLabel: "All Announcements",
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
    subtitle: "Christmas Day — in 8 days",
    badge: "Upcoming",
    icon: PartyPopper,
    route: "/employee/holidays",
    routeLabel: "All Year Holidays",
    detailsTitle: "Upcoming Holiday Calendar",
    items: [
      { label: "Christmas Day", value: "Dec 25, 2026", status: "Friday" },
      {
        label: "Year-End Company Off",
        value: "Dec 31, 2026",
        status: "Thursday",
      },
      { label: "New Year's Day", value: "Jan 01, 2027", status: "Friday" },
    ],
  },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const todayIso = getTodayIsoDate();
  const [selectedSectionId, setSelectedSectionId] = useState("attendance");

  const workLog = readWorkLog(todayIso);
  const unreadAnnouncements = readUnreadAnnouncementCount();
  const dailyReportSummary = readDailyReportSummary(todayIso);

  const activeSection =
    DASHBOARD_SECTIONS.find((section) => section.id === selectedSectionId) ||
    DASHBOARD_SECTIONS[0];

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
      : activeSection.id === "daily-report"
        ? [
          {
            label: "Today's Status",
            value: dailyReportSummary.submittedToday ? "Submitted" : "Pending",
            status: dailyReportSummary.submittedToday
              ? "Logged"
              : "Action Needed",
          },
          {
            label: "Reports Logged",
            value: `${dailyReportSummary.total} Reports`,
            status: "Total",
          },
          {
            label: "Last Submitted",
            value: dailyReportSummary.latestTime,
            status: "Recent",
          },
        ]
        : activeSection.items;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-text-primary">
            Employee Overview
          </h3>
          <p className="text-sm text-text-secondary">
            Select a quick card below to inspect your status and updates.
          </p>
        </div>

        {/* Quick Action Button: Mark Attendance */}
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
              className={`relative overflow-hidden text-left p-5 rounded-2xl border cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary ${isSelected
                  ? "bg-accent-background/10 border-secondary ring-1 ring-secondary/20 shadow-md"
                  : "bg-card border-border shadow-sm hover:border-secondary/60"
                }`}
            >
              <div className="flex items-start justify-between gap-2 mb-4">
                <div
                  className={`flex items-center justify-center w-11 h-11 rounded-xl ${isSelected
                      ? "bg-secondary text-white shadow-sm"
                      : "bg-accent-background text-secondary"
                    }`}
                >
                  <Icon size={21} />
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full ${isSelected
                      ? "bg-secondary text-white"
                      : "bg-background text-text-secondary"
                    }`}
                >
                  {section.badge}
                  <ArrowUpRight size={13} />
                </span>
              </div>

              <p className="text-xs font-semibold tracking-wide uppercase text-text-secondary">
                {section.title}
              </p>
              <p className="mt-1 text-xl font-bold text-text-primary">
                {section.id === "daily-report"
                  ? dailyReportSummary.submittedToday
                    ? "Submitted"
                    : "Pending"
                  : section.metric}
              </p>
              <p className="mt-1 text-xs text-text-muted line-clamp-1">
                {section.id === "announcements"
                  ? `${unreadAnnouncements} unread HR & team notices`
                  : section.id === "daily-report"
                    ? `${dailyReportSummary.total} reports logged`
                    : section.subtitle}
              </p>

              {isSelected && (
                <span className="absolute bottom-0 left-0 h-1 w-full bg-secondary" />
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Section Details Panel */}
      <section className="p-6 border shadow-sm rounded-2xl bg-card border-border">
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
                {activeSection.id === "announcements"
                  ? `${unreadAnnouncements} unread HR & team notices`
                  : activeSection.subtitle}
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
    </div>
  );
}
