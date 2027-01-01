import { dashboardState, reasonText, stamp } from "../utils/reports";

export default function ReportSummary({ today, retry, blocked }) {
  const { report, requiresClockOutSubmission, unavailableReason } = today;
  return (
    <section
      className="rounded-2xl bg-card border border-border p-5 shadow-sm text-sm text-text-secondary"
      aria-label="Today's reporting status"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-text-primary">
            Today · {today.date} IST
          </h2>
          <p className="mt-1">
            {report?.status === "SUBMITTED"
              ? "Submitted " + stamp(report.submittedAt)
              : report
                ? "Draft saved " + stamp(report.updatedAt)
                : "No report saved today."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="bg-accent-background rounded-full px-3 py-1 font-semibold text-primary">
            {dashboardState(today)}
          </span>
          <button
            className="underline text-primary"
            disabled={blocked}
            onClick={retry}
          >
            Refresh
          </button>
        </div>
      </div>
      {unavailableReason && (
        <p className="mt-2">{reasonText(unavailableReason)}</p>
      )}
      {requiresClockOutSubmission && report?.status !== "SUBMITTED" && (
        <p className="mt-2">
          Complete today’s report through Attendance when you clock out.
        </p>
      )}
    </section>
  );
}
