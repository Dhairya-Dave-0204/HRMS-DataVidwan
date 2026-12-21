import { useId, useRef, useState } from "react";
import { Calendar, Paperclip, Send, Trash2, Upload } from "lucide-react";
import { getOffsetIsoDate } from "@/utils/date.utils";

import {
  formatBytes,
  MAX_FILE_BYTES,
  readAttachment,
} from "@/employee/daily-work-report/utils/attachments";

function emptyForm() {
  return { date: getOffsetIsoDate(), title: "", workText: "" };
}

export default function ReportForm({ onSubmit }) {
  const fileInputRef = useRef(null);

  const dateId = useId();
  const titleId = useId();
  const textId = useId();
  const [form, setForm] = useState(emptyForm);
  const [selectedFile, setSelectedFile] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  function handleFieldChange(event) {
    const { name, value } = event.target;
    setFormError("");
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleFilePick(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFormError("File size must not exceed 3 MB.");
      return;
    }
    setFormError("");
    setSelectedFile(file);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const title = form.title.trim();
    const workText = form.workText.trim();
    if (title.length < 3) {
      setFormError(
        "Please enter a brief report title (at least 3 characters).",
      );
      return;
    }
    if (!workText && !selectedFile) {
      setFormError("Please enter work details text or upload a work file.");
      return;
    }

    setSaving(true);
    setFormError("");
    try {
      const file = selectedFile ? await readAttachment(selectedFile) : null;
      if (onSubmit({ date: form.date, title, workText, file })) {
        setForm(emptyForm());
        setSelectedFile(null);
      }
    } catch {
      setFormError("Could not read the attachment. Please select it again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="p-6 border shadow-sm lg:col-span-5 rounded-2xl bg-card border-border">
      <h2 className="text-lg font-bold text-text-primary">
        Submit Work Report
      </h2>
      <p className="mt-1 mb-5 text-xs text-text-secondary">
        Enter work notes, upload a report file, or include both.
      </p>

      <form onSubmit={handleSubmit}>
        <fieldset disabled={saving} className="min-w-0 space-y-4">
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
            <span>{saving ? "Saving..." : "Submit Daily Report"}</span>
          </button>
        </fieldset>
      </form>
    </section>
  );
}
