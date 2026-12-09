import { Route } from "react-router-dom";

import DashboardLayout from "@/app/layouts/DashboardLayout";
import EmployeeRoutes from "@/app/routes/EmployeeRoutes";

const AppRoutes = (
  <Route path="/employee" element={<DashboardLayout />}>
    {EmployeeRoutes}
  </Route>
);

export default AppRoutes;
