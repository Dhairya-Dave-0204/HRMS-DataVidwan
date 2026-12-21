import { Route, Navigate } from "react-router-dom";

import PermissionRoute from "@/core/authorization/PermissionRoute";
import { PERMISSIONS } from "@/core/authorization/permissions";

import { Announcements, Dashboard } from "@/employee/employeePages.index";
// import Profile from "@/employee/pages/Profile";
// import Attendance from "@/employee/pages/Attendance";
// import Leaves from "@/employee/pages/Leaves";
// import DailyWorkReport from "@/employee/pages/DailyWorkReport";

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

    {/* <Route path="profile" element={<Profile />} />
    <Route path="attendance" element={<Attendance />} />
    <Route path="leaves" element={<Leaves />} />
    <Route path="daily-work-report" element={<DailyWorkReport />} /> */}
  </>
);

export default EmployeeRoutes;
