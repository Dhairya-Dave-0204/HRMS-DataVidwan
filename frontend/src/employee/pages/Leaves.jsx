import { useId, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  RefreshCw,
} from "lucide-react";

const LEAVE_REQUESTS_KEY = "hrms_demo_leave_requests";

const LEAVE_BALANCE_ROWS = [
  {
    id: "cl",
    type: "Casual Leave (CL)",
    credited: 8,
    carryForward: 0,
    taken: 3,
    left: 5,
    policyNote: "Expires at year end",
  },
  {
    id: "sl",
    type: "Sick Leave (SL)",
    credited: 6,
    carryForward: 1,
    taken: 3,
    left: 4,
    policyNote: "Up to 2 days carry forward",
  },
  {
    id: "el",
    type: "Earned Leave (EL)",
    credited: 6,
    carryForward: 3,
    taken: 4,
    left: 5,
    policyNote: "Carry forward eligible",
  },
];

const DEFAULT_LEAVE_REQUESTS = [
  {
    id: "lr-001",
    type: "Casual Leave (CL)",
    fromDate: "2026-11-12",
    toDate: "2026-11-13",
    days: 2,
    reason: "Family function",
    status: "Approved",
  },
  {
    id: "lr-002",
    type: "Sick Leave (SL)",
    fromDate: "2026-10-05",
    toDate: "2026-10-05",
    days: 1,
    reason: "Fever & rest",
    status: "Approved",
  },
];

function readLeaveRequests() {
  try {
    const raw = localStorage.getItem(LEAVE_REQUESTS_KEY);
    if (!raw) return DEFAULT_LEAVE_REQUESTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_LEAVE_REQUESTS;
  } catch {
    return DEFAULT_LEAVE_REQUESTS;
  }
}

export default function Leaves() {
  const navigate = useNavigate();
  const typeId = useId();
  const fromId = useId();
  const toId = useId();
  const reasonId = useId();

  const [requests, setRequests] = useState(() => readLeaveRequests());
  const [form, setForm] = useState({
    type: "Casual Leave (CL)",
    fromDate: "",
    toDate: "",
    reason: "",
  });

  const totals = useMemo(
    () =>
      LEAVE_BALANCE_ROWS.reduce(
        (acc, row) => ({
          credited: acc.credited + row.credited,
          carryForward: acc.carryForward + row.carryForward,
          taken: acc.taken + row.taken,
          left: acc.left + row.left,
        }),
        { credited: 0, carryForward: 0, taken: 0, left: 0 },
      ),
    [],
  );

  const handleFieldChange = (e) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleApplyLeave = (e) => {
    e.preventDefault();
    if (!form.fromDate || !form.toDate) {
      toast.error("Please select start and end dates.");
      return;
    }

    const start = new Date(form.fromDate);
    const end = new Date(form.toDate);
    if (end < start) {
      toast.error("End date cannot be earlier than start date.");
      return;
    }

    const diffDays =
      Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    const newRequest = {
      id: `lr-${Date.now()}`,
      type: form.type,
      fromDate: form.fromDate,
      toDate: form.toDate,
      days: diffDays,
      reason: form.reason.trim() || "Personal leave",
      status: "Pending",
    };

    const next = [newRequest, ...requests];
    setRequests(next);
    localStorage.setItem(LEAVE_REQUESTS_KEY, JSON.stringify(next));
    setForm({
      type: "Casual Leave (CL)",
      fromDate: "",
      toDate: "",
      reason: "",
    });
    toast.success(`Leave request submitted (${diffDays} day${diffDays > 1 ? "s" : ""}).`);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Leave Balance &amp; Requests
          </h1>
          <p className="text-sm text-text-secondary">
            Track your credited leave, carry forward leave, used leave, and
            remaining balance.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/employee/dashboard")}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Credited Leave
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {totals.credited} Days
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-primary/10 text-primary">
            <CalendarDays size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Carry Forward Leave
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {totals.carryForward} Days
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-info/15 text-info">
            <RefreshCw size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Leave Taken
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {totals.taken} Days
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-warning/15 text-warning">
            <Clock size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Left Leave
            </p>
            <p className="mt-1 text-2xl font-bold text-secondary">
              {totals.left} Days
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-accent-background text-secondary">
            <CalendarCheck2 size={21} />
          </div>
        </div>
      </div>

      {/* Employee Leave Balance Table */}
      <section className="p-6 border shadow-sm rounded-2xl bg-card border-border space-y-4">
        <div>
          <h2 className="text-lg font-bold text-text-primary">
            Employee Leave Balance Table
          </h2>
          <p className="text-xs text-text-secondary">
            Detailed breakdown of annual leave, carry forward leave, taken
            leave, and left leave.
          </p>
        </div>

        <div className="overflow-x-auto border rounded-xl border-border">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b bg-background border-border text-xs font-semibold uppercase tracking-wider text-text-secondary">
                <th className="px-4 py-3.5">Leave Type</th>
                <th className="px-4 py-3.5">Credited Leave</th>
                <th className="px-4 py-3.5">Carry Forward Leave</th>
                <th className="px-4 py-3.5">Leave Taken</th>
                <th className="px-4 py-3.5">Left Leave</th>
                <th className="px-4 py-3.5">Policy Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {LEAVE_BALANCE_ROWS.map((row) => {
                const totalPool = row.credited + row.carryForward;
                const percentLeft =
                  totalPool > 0 ? Math.round((row.left / totalPool) * 100) : 0;

                return (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-background/70"
                  >
                    <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-text-primary">
                      {row.type}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary">
                      {row.credited} Days
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full bg-info/15 text-info">
                        {row.carryForward} Days
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary">
                      {row.taken} Days
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap min-w-[150px]">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex px-2.5 py-0.5 text-xs font-bold rounded-full bg-accent-background text-secondary">
                          {row.left} Days
                        </span>
                        <div className="w-20 h-2 overflow-hidden rounded-full bg-background">
                          <div
                            className="h-full rounded-full bg-secondary"
                            style={{ width: `${percentLeft}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-text-muted">
                      {row.policyNote}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-bold border-t bg-background border-border text-text-primary">
                <td className="px-4 py-3.5">Total</td>
                <td className="px-4 py-3.5">{totals.credited} Days</td>
                <td className="px-4 py-3.5">{totals.carryForward} Days</td>
                <td className="px-4 py-3.5">{totals.taken} Days</td>
                <td className="px-4 py-3.5 text-secondary">
                  {totals.left} Days Left
                </td>
                <td className="px-4 py-3.5 text-xs font-normal text-text-muted">
                  Credited + Carry Forward − Taken
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Apply Leave & History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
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
                value={form.type}
                onChange={handleFieldChange}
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
                  value={form.fromDate}
                  onChange={handleFieldChange}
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
                  value={form.toDate}
                  onChange={handleFieldChange}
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
                value={form.reason}
                onChange={handleFieldChange}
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

        <section className="p-6 border shadow-sm lg:col-span-7 rounded-2xl bg-card border-border space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h2 className="text-lg font-bold text-text-primary">
              Leave Requests History
            </h2>
            <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
              {requests.length} Requests
            </span>
          </div>

          <div className="space-y-3">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 border rounded-xl bg-background border-border"
              >
                <div>
                  <p className="text-sm font-bold text-text-primary">
                    {req.type}
                  </p>
                  <p className="mt-0.5 text-xs text-text-secondary">
                    {req.fromDate} to {req.toDate} ({req.days} day
                    {req.days > 1 ? "s" : ""})
                  </p>
                  <p className="mt-1 text-xs text-text-muted">{req.reason}</p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full ${
                    req.status === "Approved"
                      ? "bg-success/15 text-success"
                      : "bg-warning/15 text-warning"
                  }`}
                >
                  {req.status === "Approved" ? (
                    <CheckCircle2 size={12} />
                  ) : (
                    <Clock size={12} />
                  )}
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
