import { Route } from "react-router-dom";

import AuthLayout from "@/app/layouts/AuthLayout";

const GuestRoutes = (
  <Route element={<AuthLayout />}>
    <Route path="/" element={<h1>HELLO Guest route</h1>} />
  </Route>
);

export default GuestRoutes;
