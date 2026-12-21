import { NavLink } from "react-router-dom";
import { LogOut, X } from "lucide-react";
import { useAuth } from "@/core/auth/useAuth";
import { hasPermission } from "@/core/authorization/permissions";
import { TASK_POPUP_SHOWN_KEY } from "@/shared/components/Notification/notification.utils";
import { MENU_ITEMS } from "@/shared/components/Sidebar/sidebar.config";

export default function Sidebar({ isOpen, onClose }) {
  const { user, logout } = useAuth();

  function handleLogout() {
    try {
      sessionStorage.removeItem(TASK_POPUP_SHOWN_KEY);
    } catch {
      // Restricted storage must not prevent logout.
    }
    logout();
  }

  return (
    <>
      {/* Mobile & Tablet Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      {/* Desktop Sidebar / Mobile Drawer */}
      <aside
        id="dashboard-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col w-64 h-full shrink-0 bg-surface text-text-primary border-r border-border transform transition-transform duration-300 ease-in-out lg:static lg:z-30 lg:translate-x-0 ${
          isOpen
            ? "translate-x-0 shadow-2xl"
            : "-translate-x-full invisible lg:visible"
        }`}
      >
        {/* Branding */}
        <div className="flex items-start justify-between gap-2 p-6 border-b border-border">
          <div>
            <h1 className="text-2xl font-bold text-primary">DataVidwan</h1>

            <p className="text-sm text-text-secondary">HR Management System</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1.5 transition-colors rounded-lg cursor-pointer lg:hidden text-text-secondary hover:text-text-primary hover:bg-background"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {MENU_ITEMS.map((item) => {
            if (item.permission && !hasPermission(user, item.permission)) {
              return null;
            }

            const Icon = item.icon;

            if (!item.available) {
              return (
                <span
                  key={item.path}
                  aria-disabled="true"
                  title="Coming soon"
                  className="flex items-center gap-3 px-4 py-3 text-text-muted"
                >
                  <Icon size={20} />
                  {item.name}
                </span>
              );
            }

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg transition ${
                    isActive
                      ? "bg-secondary text-white shadow-sm"
                      : "text-text-secondary hover:bg-background hover:text-text-primary"
                  }`
                }
              >
                <Icon size={20} />
                <span>{item.name}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="p-4 border-t border-border">
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center w-full gap-2.5 px-4 py-3 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-error hover:bg-red-700 hover:shadow-md active:scale-95"
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
