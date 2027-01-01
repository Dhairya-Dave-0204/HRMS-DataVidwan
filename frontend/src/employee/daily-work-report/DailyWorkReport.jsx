import { useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/core/auth/useAuth";
import {
  PERMISSIONS as p,
  hasPermission,
} from "@/core/authorization/permissions";
import { getOrganizationDate } from "@/employee/holidays/holidayDates";
import {
  loadEditor,
  useTodayWorkReport,
  useReportRead,
} from "./hooks/useWorkReport";
import { calendarWindow } from "./utils/reports";
import ReportEditor from "./components/ReportEditor";
import ReportSummary from "./components/ReportSummary";
import ReportHistory from "./components/ReportHistory";

export default function DailyWorkReport() {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (
    isLoading ||
    !isAuthenticated ||
    !user?.id ||
    !hasPermission(user, p.WORK_REPORT_READ_OWN)
  )
    return null;
  return <Reports key={user.id + ":" + user.permissions.join()} user={user} />;
}

function Reports({ user }) {
  const [selection, select] = useState("");
  const [editorEpoch, reset] = useState(0);
  const [revision, refreshHistory] = useState(0);
  const [guard, setGuard] = useState({ dirty: false, busy: false });
  const onDirty = useCallback((dirty, busy) => setGuard({ dirty, busy }), []);
  const today = useTodayWorkReport(user.id);
  const date = selection || today.data?.date;
  const history = useReportRead(loadEditor, selection, selection && user.id);
  const source = selection
    ? {
        ...history,
        data: history.data &&
          today.data && { ...history.data, today: today.data },
        error: history.error || today.error,
        retry: refresh,
      }
    : {
        ...today,
        data: today.data && {
          today: today.data,
          date,
          row: today.data.report,
          permissions: today.data,
        },
      };
  function choose(next) {
    if (
      guard.busy ||
      !today.data ||
      !calendarWindow(today.data.date).includes(next)
    )
      return false;
    if (
      guard.dirty &&
      !window.confirm("Discard your unsaved text to switch dates?")
    )
      return false;
    if (next === date && !guard.dirty) {
      source.retry();
      return true;
    }
    reset((i) => i + 1);
    select(next === today.data.date ? "" : next);
    return true;
  }
  function refresh() {
    today.retry();
    if (selection) history.retry();
  }
  const year = Number((today.data?.date ?? getOrganizationDate()).slice(0, 4));
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Daily Work Report
          </h1>
          <p className="text-sm text-text-secondary">
            Save progress, submit your report and review previous entries.
          </p>
        </div>
        <Link
          to="/employee/dashboard"
          onClick={(e) => {
            if (
              guard.busy ||
              (guard.dirty && !window.confirm("Discard your unsaved report?"))
            )
              e.preventDefault();
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold border rounded-xl bg-surface border-border text-text-primary hover:text-secondary"
        >
          <ArrowLeft size={16} />
          Back to Dashboard
        </Link>
      </div>
      {today.data ? (
        <ReportSummary
          today={today.data}
          retry={refresh}
          blocked={guard.busy}
        />
      ) : today.error ? (
        <p role="alert" className="text-error">
          {today.error}{" "}
          <button onClick={refresh} className="underline">
            Refresh today
          </button>
        </p>
      ) : (
        <p role="status">Checking today’s reporting availability…</p>
      )}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
        <ReportEditor
          key={editorEpoch}
          source={source}
          user={user}
          onDirty={onDirty}
          onRefresh={refresh}
          onChange={(next) =>
            next ? choose(next) : refreshHistory((i) => i + 1)
          }
        />
        <ReportHistory
          scope={user.id}
          user={user}
          year={year}
          refreshToken={revision}
          onEdit={choose}
          blocked={guard.busy || !today.data}
        />
      </div>
    </div>
  );
}
