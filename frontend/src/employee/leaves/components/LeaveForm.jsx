import { useId } from "react";
import { CalendarPlus } from "lucide-react";
import toast from "react-hot-toast";
import { LEAVE_BALANCE_ROWS } from "@/employee/leaves/data/leaves";
import { leaveDays } from "@/employee/leaves/utils/leaveRequests";

export default function LeaveForm({ onApply }) {
  const typeId = useId();
  const fromId = useId();
  const toId = useId();
  const reasonId = useId();

  function handleApplyLeave(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { type, fromDate, toDate, reason } = Object.fromEntries(new FormData(form));
    const days = leaveDays(fromDate, toDate);
    if (!Number.isFinite(days) || days < 1) {
      toast.error("Select a valid date range. End date cannot precede start date.");
      return;
    }

    const saved = onApply({
      id: "lr-" + Date.now(),
      type,
      fromDate,
      toDate,
      days,
      reason: reason.trim() || "Personal leave",
      status: "Pending",
    });
    if (saved) form.reset();
  }

  return (
    <section className="p-6 border shadow-sm lg:col-span-5 rounded-2xl bg-card border-border">
      <div className="flex items-center gap-2 mb-1">
        <CalendarPlus size={18} className="text-secondary" />
        <h2 className="text-lg font-bold text-text-primary">Apply Leave</h2>
      </div>
      <p className="mb-4 text-xs text-text-secondary">
        Submit a new leave request for manager approval.
      </p>

      <form onSubmit={handleApplyLeave} className="space-y-4">
        <div>
          <label
            htmlFor={typeId}
            className="block mb-1.5 text-xs font-semibold text-text-primary"
          >
            Leave Type
          </label>
          <select
            id={typeId}
            name="type"
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          >
            {LEAVE_BALANCE_ROWS.map((row) => (
              <option key={row.id} value={row.type}>
                {row.type} ({row.left} days left)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={fromId}
              className="block mb-1.5 text-xs font-semibold text-text-primary"
            >
              From Date
            </label>
            <input
              id={fromId}
              type="date"
              name="fromDate"
              required
              className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
            />
          </div>

          <div>
            <label
              htmlFor={toId}
              className="block mb-1.5 text-xs font-semibold text-text-primary"
            >
              To Date
            </label>
            <input
              id={toId}
              type="date"
              name="toDate"
              required
              className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={reasonId}
            className="block mb-1.5 text-xs font-semibold text-text-primary"
          >
            Reason
          </label>
          <textarea
            id={reasonId}
            name="reason"
            rows={3}
            placeholder="Brief reason for leave..."
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none resize-y bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <button
          type="submit"
          className="w-full py-2.5 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
        >
          Submit Leave Request
        </button>
      </form>
    </section>
  );
}
