import { Navigate, Outlet } from "react-router-dom";
import PageLoadingFallback from "@/shared/components/PageLoadingFallback/PageLoadingFallback";

import { useAuth } from "@/core/auth/useAuth";

function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <PageLoadingFallback />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
