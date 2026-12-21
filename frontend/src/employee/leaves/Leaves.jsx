import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { readLeaveRequests, saveLeaveRequests } from "@/employee/leaves/utils/leaveRequests";
import {
  LeaveBalanceTable,
  LeaveForm,
  LeaveHistory,
  LeaveSummary,
} from "@/employee/leaves/components/leaveComponent.index";

export default function Leaves() {
  const { user } = useAuth();
  const canApply = hasPermission(user, PERMISSIONS.LEAVE_CREATE_OWN);
  const [requests, setRequests] = useState(() => readLeaveRequests(user.id));

  function applyLeave(request) {
    const next = [request, ...requests];
    try {
      saveLeaveRequests(user.id, next);
    } catch {
      toast.error("Could not save the request. Check browser storage and try again.");
      return false;
    }
    setRequests(next);
    toast.success("Leave request saved on this device.");
    return true;
  }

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

        <Link
          to="/employee/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <LeaveSummary />
      <LeaveBalanceTable />
      <div className={canApply ? "grid grid-cols-1 gap-6 lg:grid-cols-12" : undefined}>
        {canApply && <LeaveForm onApply={applyLeave} />}
        <LeaveHistory requests={requests} />
      </div>
    </div>
  );
}
