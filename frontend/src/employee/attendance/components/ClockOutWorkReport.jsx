import ReportForm, {
  ReportContent,
} from "../../daily-work-report/components/ReportForm";
import ReportDialog from "../../daily-work-report/components/ReportDialog";
import { useUnsaved } from "../../daily-work-report/hooks/useWorkReport";
import { sameSession } from "../utils/reportClock";

export default function ClockOutWorkReport({ clock }) {
  const { form, cancel, change, reload, verify, finish } = clock.reporting;
  useUnsaved(form?.dirty);
  if (!form) return null;
  const {
    busy,
    original,
    row,
    message,
    values,
    errors,
    changed,
    loaded,
    blocked,
  } = form;
  const expired = clock.data && clock.data.date !== original.date;
  const closed =
    expired ||
    (clock.data &&
      (!sameSession(original, clock.data) ||
        clock.data.status !== "CLOCKED_IN"));
  const reuse = row?.status === "SUBMITTED";
  return (
    <ReportDialog
      title={
        original.workReport?.requiredForClockOut
          ? "Daily Work Report · " + original.date
          : "Check clock-out"
      }
      busy={busy}
      onClose={cancel}
    >
      {expired ? (
        <p role="alert">
          The organization date changed. The previous session cannot be
          completed here. Keep a copy of your text and contact HR.
        </p>
      ) : closed ? (
        <p role="alert">
          The session changed. Check Attendance and report details for{" "}
          {original.date} before taking further action.
        </p>
      ) : (
        <p>
          Your Attendance remains active until clock-out succeeds. Time spent
          completing this form counts toward the session.
        </p>
      )}
      {message && (
        <p
          role={busy ? "status" : "alert"}
          className="font-semibold text-primary"
        >
          {message}
        </p>
      )}
      {loaded &&
        (reuse ? (
          <>
            <p>
              Your Daily Work Report has already been submitted. Complete
              Attendance using the saved submission.
            </p>
            <ReportContent row={row} />
          </>
        ) : (
          <>
            <p>
              {row
                ? "Your final text will replace the saved draft."
                : "Enter at least one section."}{" "}
              Submission locks the report.
            </p>
            <ReportForm
              values={values}
              errors={errors}
              onChange={change}
              disabled={busy || closed || blocked || changed}
            />
          </>
        ))}
      {changed && (
        <div className="border border-border p-3 rounded-xl space-y-3">
          <h3 className="font-semibold text-text-primary">
            Latest saved state
          </h3>
          {form.latest ? (
            <ReportContent row={form.latest} />
          ) : (
            <p>No saved report.</p>
          )}
          <button
            disabled={busy || closed}
            className="underline"
            onClick={reload}
          >
            Load latest and discard local changes
          </button>
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          className="px-4 py-2.5 rounded-xl border border-border bg-background font-semibold"
          disabled={busy}
          onClick={cancel}
        >
          Cancel
        </button>
        {!closed &&
          (blocked || !loaded ? (
            <button
              type="button"
              onClick={verify}
              disabled={busy}
              className="text-primary underline"
            >
              Check latest state
            </button>
          ) : (
            <button
              type="button"
              disabled={
                busy ||
                clock.loading ||
                !!clock.pending ||
                !clock.data?.canClockOut
              }
              onClick={finish}
              className="bg-secondary hover:bg-secondary-hover rounded-xl px-4 py-2.5 text-white font-semibold disabled:opacity-50"
            >
              {busy
                ? "Confirming…"
                : reuse
                  ? "Clock Out"
                  : "Submit Report & Clock Out"}
            </button>
          ))}
      </div>
    </ReportDialog>
  );
}
