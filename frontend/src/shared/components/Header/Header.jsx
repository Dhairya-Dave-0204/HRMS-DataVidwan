import { Menu } from "lucide-react";
import Notifications from "@/shared/components/Notification/Notification";

export default function Header({ isSidebarOpen, onMenuClick }) {
  return (
    <header className="z-20 flex items-center justify-between h-16 px-4 border-b shadow-sm sm:px-6 shrink-0 bg-surface border-border">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          aria-controls="dashboard-sidebar"
          aria-expanded={isSidebarOpen}
          className="p-2 transition-colors rounded-xl cursor-pointer lg:hidden text-text-secondary hover:text-text-primary hover:bg-background"
        >
          <Menu size={22} />
        </button>
      </div>

      <div className="flex items-center gap-4">
        <Notifications />
      </div>
    </header>
  );
}
