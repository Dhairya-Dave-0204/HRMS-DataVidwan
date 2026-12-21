import { useAuth } from "@/core/auth/useAuth";
import { Navigate, Outlet } from "react-router-dom";

function AuthLayout() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Navigate to="/employee/dashboard" replace />;

  return (
    <main className="min-h-screen">
      <Outlet />
    </main>
  );
}

export default AuthLayout;
