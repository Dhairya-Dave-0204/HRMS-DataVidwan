import { Route, Navigate } from "react-router-dom";

import AuthLayout from "@/app/layouts/AuthLayout";

import { Login, ForgotPassword } from "@/core/auth/pages/authPages.index";

const GuestRoutes = (
  <Route element={<AuthLayout />}>
    <Route path="/login" element={<Login />} />

    <Route path="/forgot-password" element={<ForgotPassword />} />

    <Route path="/" element={<Navigate to="/login" replace />} />
  </Route>
);

export default GuestRoutes;
