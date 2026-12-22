import { Route, Navigate } from "react-router-dom";

import PermissionRoute from "@/core/authorization/PermissionRoute";
import { PERMISSIONS } from "@/core/authorization/permissions";

import {
  Announcements,
  Attendance,
  Dashboard,
  DailyWorkReport,
  Employees,
  Holidays,
  Leaves,
  Profile,
} from "@/employee/employeePages.index";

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
      path="employees"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.DASHBOARD_READ_OWN}>
          <Employees />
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

    <Route
      path="leaves"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.LEAVE_READ_OWN}>
          <Leaves />
        </PermissionRoute>
      }
    />

    <Route
      path="profile"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.PROFILE_READ_OWN}>
          <Profile />
        </PermissionRoute>
      }
    />
  </>
);

export default EmployeeRoutes;
