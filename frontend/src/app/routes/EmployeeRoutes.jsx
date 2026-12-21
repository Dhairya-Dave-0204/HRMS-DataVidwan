import { Route, Navigate } from "react-router-dom";

import PermissionRoute from "@/core/authorization/PermissionRoute";
import { PERMISSIONS } from "@/core/authorization/permissions";

// import Dashboard from "@/employee/pages/Dashboard";
// import Profile from "@/employee/pages/Profile";
// import Attendance from "@/employee/pages/Attendance";
// import Leaves from "@/employee/pages/Leaves";
// import DailyWorkReport from "@/employee/pages/DailyWorkReport";

const EmployeeRoutes = (
  <>
    <Route index element={<Navigate to="dashboard" replace />} />

    {/* Temporary landing page until Dashboard.jsx exports a component. */}
    <Route
      path="dashboard"
      element={
        <PermissionRoute requiredPermission={PERMISSIONS.DASHBOARD_READ_OWN}>
          <h1>Employee Dashboard</h1>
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
