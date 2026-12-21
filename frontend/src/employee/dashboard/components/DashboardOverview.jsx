import { useAuth } from "@/core/auth/useAuth";
import { isMenuPathAvailable } from "@/shared/components/Sidebar/sidebar.config";
import { useNavigate } from "react-router-dom";
import { CalendarCheck, ArrowUpRight } from "lucide-react";

export default function DashboardOverview() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h3 className="text-xl font-bold text-text-primary">
          Employee Overview
        </h3>
        <p className="text-sm text-text-secondary">
          Select a quick card below to inspect your status and updates.
        </p>
      </div>

      {/* Quick Action Button: Mark Attendance */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!isMenuPathAvailable("/employee/attendance", user)}
          onClick={() => navigate("/employee/attendance")}
          className="disabled:cursor-not-allowed disabled:opacity-60 group inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white rounded-xl bg-primary shadow-sm transition-all duration-300 ease-out cursor-pointer hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-lg active:scale-95"
        >
          <CalendarCheck
            size={18}
            className="transition-transform duration-300 group-hover:scale-110"
          />
          <span>Mark Attendance</span>
          <ArrowUpRight
            size={16}
            className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </button>
      </div>
    </div>
  );
}
