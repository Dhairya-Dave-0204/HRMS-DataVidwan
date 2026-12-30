import { useEffect, useState } from "react";
import EmployeePagination from "@/employee/employees/components/EmployeePagination";
import { control, statusStyles } from "@/employee/leaves/data/leaves";
import { days, label } from "@/employee/leaves/utils/leaveRequests";
import LeaveDetails from "@/employee/leaves/components/LeaveDetails";
import LeaveState from "@/employee/leaves/components/LeaveState";

export default function LeaveHistory({
  filters,
  change,
  resource,
  types,
  allowed,
  refresh,
}) {
  const [id, setId] = useState(null);
  const last = resource.data?.pagination.totalPages;
  useEffect(() => {
    if (last != null && filters.page > Math.max(1, last))
      change({ page: Math.max(1, last) });
  }, [last, filters.page, change]);

  return (
    <section className="min-w-0 p-6 space-y-4 border shadow-sm lg:col-span-7 rounded-2xl bg-card border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
        <h2 className="text-lg font-bold text-text-primary">
          Leave Requests History &middot; {filters.year}
        </h2>
        {resource.data && (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
            {resource.data.pagination.totalRequests} Requests
          </span>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <select
          aria-label="Filter by status"
          className={control}
          value={filters.status}
          onChange={(event) => change({ status: event.target.value })}
        >
          <option value="">All statuses</option>
          {Object.keys(statusStyles).map((code) => (
            <option key={code} value={code}>
              {label(code)}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by leave type"
          className={control}
          value={filters.leaveType}
          onChange={(event) => change({ leaveType: event.target.value })}
        >
          <option value="">All leave types</option>
          {types?.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name}
            </option>
          ))}
        </select>
      </div>
      <LeaveState resource={resource} name="history">
        {({ requests, pagination }) => (
          <div className="space-y-3">
            {!requests.length && (
              <p className="text-sm text-text-secondary">
                {filters.leaveType || filters.status
                  ? "No requests match these filters."
                  : "No leave requests for this year."}
              </p>
            )}
            {requests.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setId(r.id)}
                className="flex flex-wrap items-center justify-between w-full gap-3 p-4 text-left border rounded-xl bg-background border-border hover:border-secondary"
              >
                <span className="flex-1 min-w-0 basis-44">
                  <span className="block text-sm font-bold text-text-primary">
                    {label(r.leaveType)} &middot; {label(r.durationType)}
                  </span>
                  <span className="block text-xs text-text-secondary">
                    {r.startDate} to {r.endDate} ({days(r.totalDays)})
                  </span>
                  <span className="block mt-1 text-xs text-text-muted wrap-anywhere line-clamp-2">
                    {r.reason}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-2 text-xs text-secondary">
                  <span
                    className={
                      "rounded-full px-2.5 py-1 font-semibold " +
                      statusStyles[r.status]
                    }
                  >
                    {label(r.status)}
                  </span>
                  View details
                </span>
              </button>
            ))}
            <EmployeePagination
              pagination={pagination}
              total={pagination.totalRequests}
              noun="request"
              count={requests.length}
              onPage={(page) => change({ page })}
            />
          </div>
        )}
      </LeaveState>
      {id && (
        <LeaveDetails
          key={id}
          id={id}
          allowed={allowed}
          refresh={refresh}
          close={() => setId(null)}
        />
      )}
    </section>
  );
}
