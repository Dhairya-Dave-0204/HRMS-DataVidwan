import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";
import { useLeaveData, useOrganizationDay } from "@/employee/leaves/hooks/useLeaveData";
import { getLeaveTypes, getLeaveBalances, getLeaveHistory } from "@/employee/leaves/services/leaveService";
import { updateFilters } from "@/employee/leaves/utils/leaveRequests";
import LeaveState from "@/employee/leaves/components/LeaveState";
import {
  LeaveBalanceTable, LeaveForm, LeaveHistory, LeaveSummary,
} from "@/employee/leaves/components/leaveComponent.index";

const loadTypes = (_, options) => getLeaveTypes(options);
const initial = year => ({ year, page: 1, limit: 20, status: "", leaveType: "" });

export default function Leaves() {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading || !isAuthenticated || !user?.id || !hasPermission(user, PERMISSIONS.LEAVE_READ_OWN)) return null;
  const create = hasPermission(user, PERMISSIONS.LEAVE_CREATE_OWN);
  const cancel = hasPermission(user, PERMISSIONS.LEAVE_CANCEL_OWN);
  return <EmployeeLeaves key={[user.id, create, cancel].join("-")} create={create} cancel={cancel} />;
}

function EmployeeLeaves({ create, cancel }) {
  const [today, syncTime] = useOrganizationDay();
  const [filters, setFilters] = useState(() => initial(Number(today.slice(0, 4))));
  const [revision, setRevision] = useState(1);
  const config = useLeaveData(loadTypes, null, true);
  const balances = useLeaveData(getLeaveBalances, filters.year, revision);
  const history = useLeaveData(getLeaveHistory, filters, revision);
  const change = useCallback(patch => setFilters(previous => updateFilters(previous, patch)), []);
  const refresh = () => setRevision(n => n + 1);
  function showSubmission(year) {
    setFilters(initial(year));
    refresh();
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
            Check annual balances, preview leave and track your requests.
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

      <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-text-primary">
        Entitlement year
        <button type="button" className="p-2 rounded-xl border border-border" disabled={filters.year <= 1000}
          aria-label="Previous entitlement year" onClick={() => change({ year: filters.year - 1 })}>&larr;</button>
        <span aria-live="polite">{filters.year}</span>
        <button type="button" className="p-2 rounded-xl border border-border" disabled={filters.year >= 9999}
          aria-label="Next entitlement year" onClick={() => change({ year: filters.year + 1 })}>&rarr;</button>
        <button type="button" className="text-secondary" onClick={() => change({ year: Number(today.slice(0, 4)) })}>Current year</button>
      </div>
      <LeaveState resource={balances} name="balances">{data => <>
        <LeaveSummary summary={data.summary} />
        <LeaveBalanceTable data={data} today={today} />
      </>}</LeaveState>
      <div className={create ? "grid grid-cols-1 gap-6 lg:grid-cols-12" : undefined}>
        <div className={create ? "min-w-0 lg:col-span-5" : undefined}>
          {!config.data && <LeaveState resource={config} name="leave types" />}
          {create && <LeaveForm config={config.data} today={today} syncTime={syncTime}
            onSubmitted={showSubmission} refresh={refresh} revision={revision} />}
        </div>
        <LeaveHistory filters={filters} change={change} resource={history} types={config.data?.leaveTypes}
          allowed={cancel} refresh={refresh} />
      </div>
    </div>
  );
}
