import { LEAVE_BALANCE_ROWS, totals } from "@/employee/leaves/data/leaves";

export default function LeaveBalanceTable() {
  return (
    <section className="p-6 border shadow-sm rounded-2xl bg-card border-border space-y-4">
      <div>
        <h2 className="text-lg font-bold text-text-primary">
          Employee Leave Balance Table
        </h2>
        <p className="text-xs text-text-secondary">
          Detailed breakdown of annual leave, carry forward leave, taken
          leave, and remaining leave.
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
  );
}
