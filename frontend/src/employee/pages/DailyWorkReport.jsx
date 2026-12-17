import { useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Paperclip,
  Send,
  Trash2,
  Upload,
} from "lucide-react";

const DAILY_REPORTS_KEY = "hrms_demo_daily_reports";
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const MAX_INLINE_DATA_URL_BYTES = 1024 * 1024;

function getTodayIsoDate() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function formatBytes(bytes) {
  if (!bytes) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const DEFAULT_REPORTS = [
  {
    id: "dwr-001",
    date: "2026-12-16",
    submittedAt: "06:05 PM",
    title: "Employee Portal UI & Profile Settings",
    workText:
      "Implemented interactive dashboard overview cards, employee directory table, and dark/light profile settings.",
    file: {
      name: "sprint12_progress_notes.txt",
      size: 2480,
      type: "text/plain",
      dataUrl: "",
    },
    status: "Verified",
  },
  {
    id: "dwr-002",
    date: "2026-12-15",
    submittedAt: "05:50 PM",
    title: "Demo Auth Flow & Route Guards",
    workText:
      "Connected ProtectedRoute, Login quick-fill demo credentials, and employee navigation routes.",
    file: null,
    status: "Verified",
  },
];

function readStoredReports() {
  try {
    const raw = localStorage.getItem(DAILY_REPORTS_KEY);
    if (!raw) return DEFAULT_REPORTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_REPORTS;
  } catch {
    return DEFAULT_REPORTS;
  }
}

export default function DailyWorkReport() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const dateId = useId();
  const titleId = useId();
  const textId = useId();

  const [reports, setReports] = useState(() => readStoredReports());
  const [form, setForm] = useState({
    date: getTodayIsoDate(),
    title: "",
    workText: "",
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [formError, setFormError] = useState("");

  const persistReports = (nextReports) => {
    setReports(nextReports);
    try {
      localStorage.setItem(DAILY_REPORTS_KEY, JSON.stringify(nextReports));
    } catch {
      // Fallback without inline file data URLs if localStorage quota is tight
      const stripped = nextReports.map((item) => ({
        ...item,
        file: item.file ? { ...item.file, dataUrl: "" } : null,
      }));
      localStorage.setItem(DAILY_REPORTS_KEY, JSON.stringify(stripped));
    }
  };

  const handleFieldChange = (e) => {
    if (formError) setFormError("");
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      toast.error("File size must be under 3 MB.");
      return;
    }

    if (formError) setFormError("");

    if (file.size <= MAX_INLINE_DATA_URL_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedFile({
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          dataUrl: typeof reader.result === "string" ? reader.result : "",
        });
      };
      reader.readAsDataURL(file);
    } else {
      setSelectedFile({
        name: file.name,
        size: file.size,
        type: file.type || "application/octet-stream",
        dataUrl: "",
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError("");

    const trimmedTitle = form.title.trim();
    const trimmedText = form.workText.trim();

    if (trimmedTitle.length < 3) {
      const msg = "Please enter a brief report title (at least 3 characters).";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (!trimmedText && !selectedFile) {
      const msg = "Please enter work details text or upload a work file.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const submittedAt = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const newReport = {
      id: `dwr-${Date.now()}`,
      date: form.date || getTodayIsoDate(),
      submittedAt,
      title: trimmedTitle,
      workText: trimmedText,
      file: selectedFile,
      status: "Submitted",
    };

    const nextReports = [newReport, ...reports];
    persistReports(nextReports);

    setForm({
      date: getTodayIsoDate(),
      title: "",
      workText: "",
    });
    setSelectedFile(null);
    toast.success("Daily work report submitted successfully.");
  };

  const handleDeleteReport = (id) => {
    const nextReports = reports.filter((report) => report.id !== id);
    persistReports(nextReports);
    toast.success("Report removed.");
  };

  const handleDownloadAttachment = (report) => {
    if (report.file?.dataUrl) {
      const link = document.createElement("a");
      link.href = report.file.dataUrl;
      link.download = report.file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Downloaded ${report.file.name}`);
      return;
    }

    const summaryContent = [
      `DAILY WORK REPORT`,
      `Title: ${report.title}`,
      `Date: ${report.date} (${report.submittedAt})`,
      `Status: ${report.status}`,
      report.file ? `Attachment: ${report.file.name}` : "",
      "----------------------------------------",
      "",
      report.workText || "(No text entered — file attachment only)",
    ]
      .filter(Boolean)
      .join("\n");

    const blob = new Blob([summaryContent], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.date}_${report.title.replace(/\s+/g, "_")}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Report downloaded.");
  };

  const todayDate = getTodayIsoDate();
  const hasSubmittedToday = reports.some((r) => r.date === todayDate);
  const filesCount = reports.filter((r) => Boolean(r.file)).length;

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

        <button
          type="button"
          onClick={() => navigate("/employee/dashboard")}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Today&apos;s Status
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {hasSubmittedToday ? "Submitted" : "Pending"}
            </p>
          </div>
          <div
            className={`flex items-center justify-center w-11 h-11 rounded-xl ${
              hasSubmittedToday
                ? "bg-success/15 text-success"
                : "bg-warning/15 text-warning"
            }`}
          >
            <ClipboardCheck size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Total Reports Logged
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {reports.length}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-accent-background text-secondary">
            <FileText size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Data Files Attached
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {filesCount}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-info/15 text-info">
            <Paperclip size={21} />
          </div>
        </div>
      </div>

      {/* Main Content: Submit Form + Submitted Reports List */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Submit Daily Report Form */}
        <section className="p-6 border shadow-sm lg:col-span-5 rounded-2xl bg-card border-border">
          <h2 className="text-lg font-bold text-text-primary">
            Submit Work Report
          </h2>
          <p className="mt-1 mb-5 text-xs text-text-secondary">
            Enter work notes, upload a report file, or include both.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor={dateId}
                className="flex items-center gap-1.5 mb-1.5 text-xs font-semibold text-text-primary"
              >
                <Calendar size={14} className="text-secondary" />
                <span>Report Date</span>
              </label>
              <input
                id={dateId}
                type="date"
                name="date"
                value={form.date}
                onChange={handleFieldChange}
                required
                className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
              />
            </div>

            <div>
              <label
                htmlFor={titleId}
                className="block mb-1.5 text-xs font-semibold text-text-primary"
              >
                Task / Work Summary Title
              </label>
              <input
                id={titleId}
                type="text"
                name="title"
                value={form.title}
                onChange={handleFieldChange}
                required
                placeholder="e.g. Completed Leave & Attendance API integration"
                className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
              />
            </div>

            <div>
              <label
                htmlFor={textId}
                className="block mb-1.5 text-xs font-semibold text-text-primary"
              >
                Work Details (Text / Data)
              </label>
              <textarea
                id={textId}
                name="workText"
                rows={5}
                value={form.workText}
                onChange={handleFieldChange}
                placeholder="Write tasks completed, metrics, or paste your daily report notes..."
                className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none resize-y bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
              />
            </div>

            <div>
              <span className="block mb-1.5 text-xs font-semibold text-text-primary">
                Upload Work File / Data (Optional)
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.xls,.json,.png,.jpg,.jpeg,.zip"
                onChange={handleFilePick}
                className="hidden"
              />

              {!selectedFile ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center w-full gap-1.5 p-4 text-center transition-all duration-200 border border-dashed rounded-xl cursor-pointer bg-background border-border-strong text-text-secondary hover:border-secondary hover:text-secondary"
                >
                  <Upload size={20} />
                  <span className="text-xs font-semibold">
                    Click to upload file (PDF, CSV, Excel, TXT, Docs, Image)
                  </span>
                  <span className="text-[11px] text-text-muted">
                    Max size 3 MB
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 p-3 border rounded-xl bg-accent-background/60 border-secondary/40">
                  <div className="flex items-center gap-2 min-w-0">
                    <Paperclip size={16} className="text-secondary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate text-text-primary">
                        {selectedFile.name}
                      </p>
                      <p className="text-[11px] text-text-secondary">
                        {formatBytes(selectedFile.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    aria-label="Remove selected file"
                    className="p-1.5 text-error transition-colors rounded-lg cursor-pointer hover:bg-error/10"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </div>

            {formError && (
              <p
                role="alert"
                className="px-3 py-2 text-xs text-red-600 border border-red-200 rounded-lg bg-red-50"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="inline-flex items-center justify-center w-full gap-2 py-2.5 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
            >
              <Send size={16} />
              <span>Submit Daily Report</span>
            </button>
          </form>
        </section>

        {/* Submitted Reports List */}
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
                        onClick={() => handleDownloadAttachment(report)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors border rounded-lg cursor-pointer bg-card border-border text-text-primary hover:border-secondary hover:text-secondary"
                        title="Download report or attachment"
                      >
                        <Download size={13} />
                        <span>Download</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteReport(report.id)}
                        aria-label={`Delete ${report.title}`}
                        className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-error hover:bg-error/10"
                      >
                        <Trash2 size={14} />
                      </button>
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
      </div>
    </div>
  );
}
