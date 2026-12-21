import { useAuth } from "@/core/auth/useAuth";
import { hasPermission } from "@/core/authorization/permissions";

export default function PermissionRoute({ requiredPermission, children }) {
  const { user } = useAuth();
  if (hasPermission(user, requiredPermission)) return children;

  return (
    <section
      role="alert"
      className="rounded-xl border border-border bg-surface p-6"
    >
      <h1 className="text-xl font-bold text-primary">Access denied</h1>
      <p className="mt-2 text-text-secondary">
        You do not have permission to view this page. Contact HR if you need
        access.
      </p>
    </section>
  );
}
