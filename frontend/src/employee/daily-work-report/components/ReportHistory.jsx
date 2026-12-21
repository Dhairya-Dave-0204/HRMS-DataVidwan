import { CheckCircle2, Download, Paperclip, Trash2 } from "lucide-react";

import {
  downloadReport,
  formatBytes,
} from "@/employee/daily-work-report/utils/attachments";

export default function ReportHistory({ reports, onDelete }) {
  return (
    <section className="p-6 border shadow-sm lg:col-span-7 rounded-2xl bg-card border-border space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
        <div>
          <h2 className="text-lg font-bold text-text-primary">
            Submitted Reports History
          </h2>
          <p className="text-xs text-text-secondary">
            All uploaded work data and text reports.
          </p>
        </div>
        <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
          {reports.length} Total
        </span>
      </div>

      {reports.length === 0 ? (
        <p className="py-10 text-sm text-center text-text-secondary">
          No daily work reports submitted yet.
        </p>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <article
              key={report.id}
              className="p-4 transition-colors border rounded-xl bg-background border-border hover:border-secondary/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    {report.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-text-muted">
                    {report.date} • Logged at {report.submittedAt}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-success/15 text-success">
                    <CheckCircle2 size={12} />
                    {report.status}
                  </span>

                  <button
                    type="button"
                    onClick={() => downloadReport(report)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors border rounded-lg cursor-pointer bg-card border-border text-text-primary hover:border-secondary hover:text-secondary"
                    title="Download report or attachment"
                  >
                    <Download size={13} />
                    <span>Download</span>
                  </button>

                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(report.id)}
                      aria-label={`Delete ${report.title}`}
                      className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-error hover:bg-error/10"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {report.workText && (
                <p className="mt-3 text-sm whitespace-pre-wrap text-text-secondary">
                  {report.workText}
                </p>
              )}

              {report.file && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 mt-3 text-xs border rounded-lg bg-card border-border text-text-primary">
                  <Paperclip size={13} className="text-secondary" />
                  <span className="font-medium">{report.file.name}</span>
                  <span className="text-text-muted">
                    ({formatBytes(report.file.size)})
                  </span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
