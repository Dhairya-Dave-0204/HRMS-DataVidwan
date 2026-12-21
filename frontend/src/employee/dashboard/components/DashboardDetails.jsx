import { useAuth } from "@/core/auth/useAuth";
import { isMenuPathAvailable } from "@/shared/components/Sidebar/sidebar.config";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Clock, CheckCircle2 } from "lucide-react";

export default function DashboardDetails({
  activeSection,
  sectionItems,
  unreadAnnouncements,
}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <section className="p-6 border shadow-sm rounded-2xl bg-card border-border">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-accent-background text-secondary">
            <activeSection.icon size={20} />
          </div>
          <div>
            <h4 className="text-lg font-bold text-text-primary">
              {activeSection.detailsTitle}
            </h4>
            <p className="text-xs text-text-secondary">
              {activeSection.id === "announcements"
                ? `${unreadAnnouncements} unread HR & team notices`
                : activeSection.subtitle}
            </p>
          </div>
        </div>

        {activeSection.route && (
          <button
            type="button"
            disabled={!isMenuPathAvailable(activeSection.route, user)}
            onClick={() => navigate(activeSection.route)}
            className="disabled:cursor-not-allowed disabled:opacity-60 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-lg shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
          >
            {activeSection.routeLabel}
            <ArrowUpRight size={16} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {sectionItems.map((item) => (
          <div
            key={item.label}
            className="p-4 transition-all duration-200 border rounded-xl bg-background border-border hover:border-secondary/50 hover:shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-text-secondary">
                {item.label}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-secondary">
                {activeSection.id === "upcoming-holidays" ? (
                  <Clock size={12} />
                ) : (
                  <CheckCircle2 size={12} />
                )}
                {item.status}
              </span>
            </div>
            <p className="mt-2 text-base font-bold text-text-primary">
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
