import { useState, useRef, useLayoutEffect } from "react";
import { Link } from "react-router-dom";
import {
  calendarWindow,
  fields,
  trimmed,
  changes,
  keys,
  sameVersion,
  validate,
  reasonText,
  allowed,
  problem,
  currentDate,
  stamp,
  sameContent,
} from "../utils/reports";
import {
  createWorkReport,
  updateWorkReport,
  submitWorkReport,
} from "../services/workReportService";
import { loadEditor, useUnsaved } from "../hooks/useWorkReport";
import ReportForm, { ReportContent } from "./ReportForm";
import ReportDialog from "./ReportDialog";

export default function ReportEditor({
  source,
  user,
  onChange,
  onRefresh,
  onDirty,
}) {
  const [local, setLocal] = useState(null);
  const [message, say] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [unknown, block] = useState(false);
  const lock = useRef(null);
  const latest = source.data;
  const base = local?.base ?? latest;
  const row = base?.row;
  const values = local?.values ?? fields(row);
  const dirty = !!local && keys.some((k) => values[k] !== fields(row)[k]);
  const conflict =
    local &&
    latest &&
    (base.date !== latest.date || !sameVersion(base.row, latest.row));
  useUnsaved(dirty);
  useLayoutEffect(() => {
    onDirty(dirty, busy);
  }, [dirty, busy, onDirty]);
  useLayoutEffect(
    () => () => {
      lock.current?.abort();
      lock.current = null;
    },
    [],
  );
  if (!base)
    return (
      <div role="status">
        {source.error ? (
          <>
            {source.error}{" "}
            <button className="underline" onClick={source.retry}>
              Retry report
            </button>
          </>
        ) : (
          "Loading work report…"
        )}
      </div>
    );
  const today = latest?.today ?? base.today;
  const historic = base.date !== today.date;
  const stale =
    latest && !calendarWindow(latest.today.date).includes(base.date);
  const flags =
    latest?.permissions ??
    (historic
      ? {
          canCreateDraft:
            today.isConfigured &&
            (!today.effectiveStartDate ||
              base.date >= today.effectiveStartDate) &&
            today.unavailableReason !== "DWR_STORAGE_NOT_READY",
        }
      : base.permissions);
  const access = allowed(user, row, flags);
  const active =
    base.date === today.date && today.attendanceStatus === "CLOCKED_IN";
  const ready =
    !stale &&
    !!latest &&
    !conflict &&
    !unknown &&
    !busy &&
    !source.loading &&
    currentDate(latest.today) === latest.today.date;
  const canSave = access.edit && (!row || dirty);
  const canSubmit = access.submit && !active && row && (!dirty || access.edit);
  const needsClock = today.requiresClockOutSubmission;
  const reason =
    flags.unavailableReason ??
    (row && !active && flags.independentSubmissionUnavailableReason);
  function edit(values) {
    setLocal({ base, values });
    setErrors({});
    say("");
  }
  function discard() {
    if (
      dirty &&
      !window.confirm("Discard your unsaved work and load the latest report?")
    )
      return;
    setLocal(null);
    block(false);
    setErrors({});
    say("");
    source.retry();
  }
  function ask() {
    const issues = validate(values, true);
    setErrors(issues);
    if (!Object.keys(issues).length) setConfirm(true);
  }
  async function write(final) {
    if (lock.current || !ready || !(final ? canSubmit : canSave)) return;
    const issues = validate(values, final);
    setErrors(issues);
    if (Object.keys(issues).length) return;
    const controller = new AbortController();
    lock.current = controller;
    const { signal } = controller;
    setBusy(true);
    setConfirm(false);
    say("");
    let saved = row,
      wrote = false,
      submitting = false;
    setLocal({ base, values });
    try {
      if (currentDate(latest.today) !== latest.today.date) throw Error();
      if (!row || dirty) {
        saved = row
          ? await updateWorkReport(row.id, row.version, changes(values, row))
          : await createWorkReport(base.date, trimmed(values));
        if (signal.aborted) return;
        wrote = true;
        onChange();
        setLocal({ base: { ...base, row: saved }, values: fields(saved) });
      }
      if (final) {
        if (
          !sameContent(saved, values) ||
          currentDate(latest.today) !== latest.today.date
        )
          throw Error();
        submitting = true;
        saved = await submitWorkReport(saved.id, saved.version);
        if (signal.aborted) return;
        onChange();
      }
      setLocal({ base: { ...base, row: saved }, values: fields(saved) });
      say(final ? "Report submitted." : "Draft saved.");
      onRefresh();
    } catch (error) {
      if (signal.aborted) return;
      block(true);
      const prefix = wrote ? "Draft saved. Submission was not confirmed. " : "";
      say(prefix + problem(error) + " Checking the saved report…");
      try {
        const check = await loadEditor(base.date, { signal });
        if (signal.aborted) return;
        const other = check.row;
        const confirmed =
          other &&
          sameContent(other, values) &&
          (!saved || saved.id === other.id) &&
          (submitting
            ? other.status === "SUBMITTED"
            : other.status === "DRAFT" &&
              (!row || other.version > row.version));
        if (confirmed) {
          setLocal({ base: check, values: fields(other) });
          say(
            other.status === "SUBMITTED"
              ? "Submission confirmed."
              : "Draft confirmed. Review before submitting.",
          );
          onChange();
        } else {
          say(
            prefix +
              problem(error) +
              (sameVersion(saved, other)
                ? " The saved state is unchanged. Review before retrying."
                : " Compare the latest saved report below."),
          );
        }
        block(false);
        onRefresh();
      } catch {
        if (!signal.aborted)
          say(
            prefix +
              "Outcome unknown. Refresh to verify the saved report before retrying.",
          );
      }
    } finally {
      if (lock.current === controller) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card shadow-sm p-4 sm:p-6 space-y-4 text-sm text-text-secondary">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-text-primary">
          {row?.status === "SUBMITTED"
            ? "Submitted report"
            : row
              ? "Edit draft"
              : "New report"}
        </h2>
        <label className="flex items-center gap-2">
          Report date{" "}
          <input
            type="date"
            required
            value={base.date}
            min={calendarWindow(today.date)[3]}
            max={today.date}
            disabled={busy}
            onChange={(e) => onChange(e.target.value)}
            className="min-w-0 bg-background border border-border p-2 rounded-xl text-primary"
          />
        </label>
      </div>
      {stale && (
        <p role="alert">
          The reporting date changed. Copy your work before switching dates.
        </p>
      )}
      {historic && !row && (
        <p>The server checks eligibility when you save this date.</p>
      )}
      {row?.status === "SUBMITTED" ? (
        <>
          <p>Submitted reports are locked.</p>
          <ReportContent row={row} />
        </>
      ) : (
        <>
          {!row && access.edit && (
            <p>Save a draft first to check submission availability.</p>
          )}
          {row && <p>Draft updated {stamp(row.updatedAt)}</p>}
          {reason && <p>{reasonText(reason)}</p>}
          {active && (
            <p>
              {needsClock
                ? "Submit this report when you clock out."
                : "You can submit independently after clock-out if still eligible."}{" "}
              <Link
                onClick={(event) => {
                  if (
                    busy ||
                    (dirty &&
                      !window.confirm(
                        "Discard your unsaved text and open Attendance?",
                      ))
                  )
                    event.preventDefault();
                }}
                to="/employee/attendance"
                className="underline text-primary"
              >
                Open Attendance
              </Link>
            </p>
          )}
          {!access.edit && !reason && <p>Draft editing is unavailable.</p>}
          <ReportForm
            values={values}
            errors={errors}
            disabled={!ready || !access.edit}
            onChange={edit}
          />
          <div className="flex flex-wrap gap-2 items-center">
            {access.edit && (
              <button
                className="bg-primary rounded-xl text-white px-4 py-2.5 font-semibold disabled:opacity-50"
                onClick={() => write(false)}
                disabled={!canSave || !ready}
              >
                Save Draft
              </button>
            )}
            {access.submit && (
              <button
                className="bg-secondary rounded-xl text-white px-4 py-2.5 font-semibold disabled:opacity-50"
                disabled={!canSubmit || !ready}
                onClick={ask}
              >
                Submit Report
              </button>
            )}
            {dirty && <span>Unsaved changes</span>}
          </div>
        </>
      )}
      <div role="status">{busy ? "Saving…" : message}</div>
      {(source.loading || source.error) && (
        <p role="status">{source.error || "Checking the latest version…"}</p>
      )}
      {conflict && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-border bg-background p-4"
        >
          <h3 className="text-text-primary font-semibold">
            The saved report changed. Your local text is preserved above.
          </h3>
          {latest.row ? (
            <ReportContent row={latest.row} />
          ) : (
            <p>No stored report was found.</p>
          )}
        </div>
      )}
      {(unknown || source.error) && (
        <button
          className="underline"
          disabled={busy}
          onClick={() => {
            block(false);
            source.retry();
          }}
        >
          Check saved state
        </button>
      )}
      {(dirty || conflict) && latest && (
        <button
          className="text-primary underline"
          disabled={busy || unknown}
          onClick={discard}
        >
          Discard local changes and reload
        </button>
      )}
      {confirm && (
        <ReportDialog
          title="Submit your daily report?"
          onClose={() => setConfirm(false)}
        >
          <p>
            {dirty || !row ? "Your draft will be saved first. " : ""}Once
            submitted, this report cannot be edited. Do you want to continue?
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              className="px-4 py-2 border border-border rounded-xl"
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>
            <button
              className="bg-secondary text-white rounded-xl px-4 py-2 disabled:opacity-50"
              disabled={!ready || !canSubmit}
              onClick={() => write(true)}
            >
              Confirm submission
            </button>
          </div>
        </ReportDialog>
      )}
    </section>
  );
}
