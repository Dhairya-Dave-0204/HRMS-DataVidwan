import {
  LayoutDashboard,
  Megaphone,
  Users,
  CalendarCheck,
  CalendarDays,
  PartyPopper,
  ClipboardCheck,
  UserCircle,
} from "lucide-react";

import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";

export const MENU_ITEMS = [
  {
    name: "Dashboard",
    path: "/employee/dashboard",
    icon: LayoutDashboard,
    available: true,
    permission: PERMISSIONS.DASHBOARD_READ_OWN,
  },
  {
    name: "Announcements",
    path: "/employee/announcements",
    icon: Megaphone,
    available: true,
    permission: PERMISSIONS.DASHBOARD_READ_OWN,
  },
  {
    name: "Employees",
    path: "/employee/employees",
    icon: Users,
    available: true,
    permission: PERMISSIONS.DIRECTORY_READ_ALL,
  },
  {
    name: "Attendance",
    path: "/employee/attendance",
    icon: CalendarCheck,
    available: true,
    permission: PERMISSIONS.ATTENDANCE_READ_OWN,
  },
  {
    name: "Holidays",
    path: "/employee/holidays",
    icon: PartyPopper,
    available: true,
    permission: PERMISSIONS.DASHBOARD_READ_OWN,
  },
  {
    name: "Leaves",
    path: "/employee/leaves",
    icon: CalendarDays,
    available: true,
    permission: PERMISSIONS.LEAVE_READ_OWN,
  },
  {
    name: "Daily Work",
    path: "/employee/daily-work-report",
    icon: ClipboardCheck,
    available: true,
    permission: PERMISSIONS.WORK_REPORT_READ_OWN,
  },
  {
    name: "Profile",
    path: "/employee/profile",
    icon: UserCircle,
    available: true,
    permission: PERMISSIONS.PROFILE_READ_OWN,
  },
];

export function isMenuPathAvailable(path, user) {
  const item = MENU_ITEMS.find((entry) => entry.path === path);
  return item?.available && hasPermission(user, item.permission);
}
