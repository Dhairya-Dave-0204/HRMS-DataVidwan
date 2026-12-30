import { days } from "@/employee/leaves/utils/leaveRequests";
import { upcomingHolidays } from "@/employee/holidays/data/holidays";
import {
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  Megaphone,
  PartyPopper,
} from "lucide-react";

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
    icon: CalendarDays,
    route: "/employee/leaves",
    routeLabel: "Manage Leaves",
    detailsTitle: "Available Leave Breakdown",
  },
  {
    id: "daily-report",
    title: "Daily Work Report",
    metric: "Submitted",
    subtitle: "Daily report activity",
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
];

export function getDashboardSections(today, leave) {
  const upcoming = upcomingHolidays(today, 3);
  const next = upcoming[0];
  return [
    ...DASHBOARD_SECTIONS.flatMap((section) => {
      if (section.id !== "leave-balance") return [section];
      if (!leave) return [];
      const data = leave.data;
      return [
        {
          ...section,
          metric: leave.loading
            ? "Loading..."
            : days(data?.summary.totalAvailableDays),
          subtitle: data
            ? data.year + " paid leave available"
            : leave.error || "Annual paid leave",
          badge: leave.loading
            ? "Loading"
            : !data
              ? "Unavailable"
              : data.summary.isFullyProvisioned
                ? "Available"
                : "Partial",
          items:
            data?.balances
              .filter((row) => row.isPaid)
              .map((row) => ({
                label: row.name,
                value: days(row.availableDays),
                status: row.isProvisioned ? "Available" : "Not provisioned",
              })) ?? [],
        },
      ];
    }),
    {
      id: "upcoming-holidays",
      title: "Upcoming Holidays",
      metric: next ? next.date.split(",")[0] : "None scheduled",
      subtitle: next?.name ?? "No upcoming holidays",
      badge: "Upcoming",
      icon: PartyPopper,
      route: "/employee/holidays",
      routeLabel: "All Year Holidays",
      detailsTitle: "Upcoming Holiday Calendar",
      items: upcoming.map(({ name, date, day }) => ({
        label: name,
        value: date,
        status: day,
      })),
    },
  ];
}
