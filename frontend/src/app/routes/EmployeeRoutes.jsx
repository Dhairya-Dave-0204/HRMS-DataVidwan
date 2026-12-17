import { Route, Navigate } from "react-router-dom";

import Dashboard from "@/employee/pages/Dashboard";
import Employees from "@/employee/pages/Employees";
import Holidays from "@/employee/pages/Holidays";
import Announcements from "@/employee/pages/Announcements";
import Profile from "@/employee/pages/Profile";
import Attendance from "@/employee/pages/Attendance";
import Leaves from "@/employee/pages/Leaves";
import DailyWorkReport from "@/employee/pages/DailyWorkReport";

const EmployeeRoutes = (
  <>
    <Route index element={<Navigate to="dashboard" replace />} />

    <Route path="dashboard" element={<Dashboard />} />
    <Route path="employees" element={<Employees />} />
    <Route path="holidays" element={<Holidays />} />
    <Route path="announcements" element={<Announcements />} />
    <Route path="profile" element={<Profile />} />
    <Route path="attendance" element={<Attendance />} />
    <Route path="leaves" element={<Leaves />} />
    <Route path="daily-work-report" element={<DailyWorkReport />} />
  </>
);

export default EmployeeRoutes;
