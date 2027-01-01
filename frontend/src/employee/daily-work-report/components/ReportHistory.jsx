import { useState } from "react";
import {
  getWorkReportHistory,
  getWorkReportById,
} from "../services/workReportService";
import { useReportRead } from "../hooks/useWorkReport";
import { allowed, stamp, reasonText, calendarWindow } from "../utils/reports";
import EmployeePagination from "@/employee/employees/components/EmployeePagination";
import ReportDialog from "./ReportDialog";
import { ReportContent } from "./ReportForm";

const field =
  "w-full bg-background border border-border text-text-primary rounded-xl py-2 px-2";
export default function ReportHistory({
  scope,
  user,
  refreshToken,
  onEdit,
  blocked,
  year,
}) {
  const [filters, set] = useState({
    year,
    month: "",
    status: "",
    limit: 10,
    page: 1,
  });
  const [id, inspect] = useState(null);
  const list = useReportRead(
    getWorkReportHistory,
    filters,
    scope + ":" + refreshToken,
  );
  const detail = useReportRead(
    getWorkReportById,
    id,
    id && scope + ":" + refreshToken,
  );
  const { reports, pagination } = list.data ?? {};
  const row = detail.data?.report;
  const flags = detail.data?.availability;
  const canEdit =
    row?.status === "DRAFT" &&
    calendarWindow(detail.data.today).includes(row.reportDate) &&
    (allowed(user, row, flags).edit || allowed(user, row, flags).submit);
  function filter(key, value) {
    set({ ...filters, [key]: value, page: 1 });
  }
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-border p-4 sm:p-6 shadow-sm bg-card text-sm text-text-secondary">
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <h2 className="text-lg font-bold text-text-primary">Report history</h2>
        <button className="text-primary underline" onClick={list.retry}>
          Refresh history
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label>
          Year
          <select
            className={field}
            value={filters.year}
            onChange={(e) => filter("year", +e.target.value)}
          >
            {Array.from({ length: Math.min(year - 999, 100) }, (_, i) => (
              <option key={i}>{year - i}</option>
            ))}
          </select>
        </label>
        <label>
          Month
          <select
            className={field}
            value={filters.month}
            onChange={(e) => filter("month", e.target.value)}
          >
            <option value="">All months</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i + 1}>
                {new Intl.DateTimeFormat("en", {
                  month: "long",
                  timeZone: "UTC",
                }).format(Date.UTC(2000, i, 1))}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            className={field}
            value={filters.status}
            onChange={(e) => filter("status", e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
          </select>
        </label>
        <label>
          Per page
          <select
            className={field}
            value={filters.limit}
            onChange={(e) => filter("limit", +e.target.value)}
          >
            {[10, 20, 50, 100].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      {list.loading ? (
        <p role="status">Loading report history…</p>
      ) : list.error ? (
        <p role="alert">
          {list.error}{" "}
          <button className="underline" onClick={list.retry}>
            Retry history
          </button>
        </p>
      ) : reports?.length ? (
        <>
          <ul className="divide-y divide-border">
            {reports.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between flex-wrap gap-2 py-4"
              >
                <div>
                  <h3 className="text-text-primary font-semibold">
                    {item.reportDate} ·{" "}
                    {item.status === "DRAFT" ? "Draft" : "Submitted"}
                  </h3>
                  <p className="mt-1 text-xs">
                    {item.submittedAt
                      ? "Submitted " + stamp(item.submittedAt)
                      : "Updated " + stamp(item.updatedAt)}
                    {item.hasManagerFeedback && " · Feedback available"}
                  </p>
                </div>
                <button
                  className="text-primary bg-background border border-border px-3 py-2 rounded-xl font-semibold"
                  aria-label={"View details for " + item.reportDate}
                  onClick={() => inspect(item.id)}
                >
                  View details
                </button>
              </li>
            ))}
          </ul>
          <EmployeePagination
            pagination={pagination}
            total={pagination.totalReports}
            count={reports.length}
            noun="report"
            onPage={(page) => set({ ...filters, page })}
          />
        </>
      ) : (
        <p role="status">
          No work reports found for the selected filters.{" "}
          {filters.page > 1 && (
            <button className="underline" onClick={() => filter("page", 1)}>
              First page
            </button>
          )}
        </p>
      )}
      {id && (
        <ReportDialog title="Work report details" onClose={() => inspect(null)}>
          {detail.loading ? (
            <p role="status">Loading report…</p>
          ) : detail.error ? (
            <p role="alert">
              {detail.error}{" "}
              <button className="underline" onClick={detail.retry}>
                Retry details
              </button>
            </p>
          ) : (
            <>
              <ReportContent row={row} />
              {row.status === "DRAFT" && flags.unavailableReason && (
                <p>{reasonText(flags.unavailableReason)}</p>
              )}
              {canEdit && (
                <button
                  disabled={blocked}
                  className="bg-primary rounded-xl text-white py-2 px-4"
                  onClick={() => {
                    if (onEdit(row.reportDate)) inspect(null);
                  }}
                >
                  Open Draft
                </button>
              )}
            </>
          )}
          <button className="underline ml-2" onClick={() => inspect(null)}>
            Close
          </button>
        </ReportDialog>
      )}
    </section>
  );
}
