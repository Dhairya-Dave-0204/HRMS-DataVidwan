import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import toast from "react-hot-toast";

import { useAuth } from "@/core/auth/useAuth";
import { PERMISSIONS, hasPermission } from "@/core/authorization/permissions";

import {
  readReports,
  saveReports,
} from "@/employee/daily-work-report/utils/reports";

import {
  ReportForm,
  ReportHistory,
  ReportSummary,
} from "@/employee/daily-work-report/components/reportComponent.index";

export default function DailyWorkReport() {
  const { user } = useAuth();
  const canCreate = hasPermission(user, PERMISSIONS.WORK_REPORT_CREATE_OWN);
  const [reports, setReports] = useState(() => readReports(user.id));

  function persist(next, message) {
    try {
      saveReports(user.id, next);
    } catch {
      toast.error(
        "Cannot save changes. Check browser storage or try a smaller file.",
      );
      return false;
    }
    setReports(next);
    toast.success(message);
    return true;
  }

  function submitReport(fields) {
    const report = {
      ...fields,
      id: "dwr-" + Date.now(),
      submittedAt: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      status: "Submitted",
    };
    return persist(
      [report, ...reports],
      "Daily work report saved on this device.",
    );
  }

  function deleteReport(id) {
    persist(
      reports.filter((report) => report.id !== id),
      "Report removed.",
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Daily Work Report
          </h1>
          <p className="text-sm text-text-secondary">
            Write your daily work summary or upload work data/files for review.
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

      <ReportSummary reports={reports} />
      <div
        className={
          canCreate ? "grid grid-cols-1 gap-6 lg:grid-cols-12" : undefined
        }
      >
        {canCreate && <ReportForm onSubmit={submitReport} />}
        <ReportHistory
          reports={reports}
          onDelete={canCreate ? deleteReport : undefined}
        />
      </div>
    </div>
  );
}
