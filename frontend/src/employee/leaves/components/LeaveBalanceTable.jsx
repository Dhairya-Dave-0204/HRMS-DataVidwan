import { days } from "@/employee/leaves/utils/leaveRequests";

export default function LeaveBalanceTable({
  data: { balances, year, summary, eligibility },
  today,
}) {
  return (
    <section className="p-6 space-y-4 border shadow-sm rounded-2xl bg-card border-border">
      <div>
        <h2 className="text-lg font-bold text-text-primary">
          Employee Leave Balance Table
        </h2>
        <p className="text-xs text-text-secondary">
          {year} paid balances include reservations for pending requests.
        </p>
        {!summary.isFullyProvisioned && (
          <p role="status" className="text-sm text-text-primary">
            Some paid balances are unavailable. Annual totals will appear once
            all balances are configured.
          </p>
        )}
        <p className="mt-2 text-sm text-text-secondary">
          {!eligibility.isConfigured
            ? "Leave eligibility has not been configured."
            : (eligibility.leaveStartDate > today
                ? "Eligibility begins "
                : "Eligible since ") + eligibility.leaveStartDate}
        </p>
      </div>

      <div className="overflow-x-auto border rounded-xl border-border">
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold tracking-wider uppercase border-b bg-background border-border text-text-secondary">
              <th className="px-4 py-3.5">Leave Type</th>
              <th className="px-4 py-3.5">Allocated</th>
              <th className="px-4 py-3.5">Reserved</th>
              <th className="px-4 py-3.5">Consumed</th>
              <th className="px-4 py-3.5">Available</th>
              <th className="px-4 py-3.5">Policy Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {balances.map((row) => {
              const totalPool = row.allocatedDays;
              const percentLeft =
                totalPool > 0
                  ? Math.round((row.availableDays / totalPool) * 100)
                  : 0;

              return (
                <tr
                  key={row.leaveType}
                  className="transition-colors hover:bg-background/70"
                >
                  <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-text-primary">
                    {row.name}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary">
                    {row.isPaid ? days(row.allocatedDays) : "N/A"}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full bg-info/15 text-info">
                      {row.isPaid ? days(row.reservedDays) : "N/A"}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary">
                    {row.isPaid ? days(row.consumedDays) : "N/A"}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap min-w-[150px]">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex px-2.5 py-0.5 text-xs font-bold rounded-full bg-accent-background text-secondary">
                        {row.isPaid ? days(row.availableDays) : "N/A"}
                      </span>
                      {row.isProvisioned && (
                        <div className="w-20 h-2 overflow-hidden rounded-full bg-background">
                          <div
                            className="h-full rounded-full bg-secondary"
                            style={{ width: `${percentLeft}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-text-muted">
                    {!row.isPaid
                      ? "No fixed entitlement"
                      : row.isProvisioned
                        ? "Paid"
                        : "Not provisioned"}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-bold border-t bg-background border-border text-text-primary">
              <td className="px-4 py-3.5">Total</td>
              <td className="px-4 py-3.5">
                {days(summary.totalAllocatedDays)}
              </td>
              <td className="px-4 py-3.5">{days(summary.totalReservedDays)}</td>
              <td className="px-4 py-3.5">{days(summary.totalConsumedDays)}</td>
              <td className="px-4 py-3.5 text-secondary">
                {days(summary.totalAvailableDays)}
              </td>
              <td className="px-4 py-3.5 text-xs font-normal text-text-muted">
                Paid leave only
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
