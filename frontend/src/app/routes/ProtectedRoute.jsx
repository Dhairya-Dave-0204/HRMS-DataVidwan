import { Navigate, Outlet } from "react-router-dom";
import PageLoadingFallback from "@/shared/components/PageLoadingFallback/PageLoadingFallback";

// import { useAuth } from "@/core/auth/useAuth";

function ProtectedRoute() {
  // const { isAuthenticated, isLoading } = useAuth();
  let isLoading, isAuthenticated;

  if (isLoading) {
    return <PageLoadingFallback />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
