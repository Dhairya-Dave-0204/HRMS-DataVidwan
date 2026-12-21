import { Route, Navigate } from "react-router-dom";

import PermissionRoute from "@/core/authorization/PermissionRoute";
import { PERMISSIONS } from "@/core/authorization/permissions";

import {
  Announcements,
  Attendance,
  Dashboard,
  DailyWorkReport,
  Holidays,
} from "@/employee/employeePages.index";
// import Profile from "@/employee/pages/Profile";
// import Leaves from "@/employee/pages/Leaves";

const EmployeeRoutes = (
  <>
    <Route index element={<Navigate to="dashboard" replace />} />

    <Route
      path="dashboard"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.DASHBOARD_READ_OWN}>
          <Dashboard />
        </PermissionRoute>
      }
    />

    <Route
      path="announcements"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.DASHBOARD_READ_OWN}>
          <Announcements />
        </PermissionRoute>
      }
    />

    <Route
      path="attendance"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.ATTENDANCE_READ_OWN}>
          <Attendance />
        </PermissionRoute>
      }
    />

    <Route
      path="daily-work-report"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.WORK_REPORT_READ_OWN}>
          <DailyWorkReport />
        </PermissionRoute>
      }
    />

    <Route
      path="holidays"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.DASHBOARD_READ_OWN}>
          <Holidays />
        </PermissionRoute>
      }
    />

    {/* <Route path="profile" element={<Profile />} />
    <Route path="leaves" element={<Leaves />} /> */}
  </>
);

export default EmployeeRoutes;
