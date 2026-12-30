import { useEffect, useRef, useState } from "react";
import { CalendarPlus } from "lucide-react";
import toast from "react-hot-toast";
import { getOrganizationDate } from "@/employee/holidays/holidayDates";
import { action, control } from "@/employee/leaves/data/leaves";
import {
  application,
  canSubmit,
  label,
  leaveError,
  validation,
} from "@/employee/leaves/utils/leaveRequests";
import {
  previewLeave,
  submitLeave,
} from "@/employee/leaves/services/leaveService";
import LeavePreview from "@/employee/leaves/components/LeavePreview";

const empty = {
  leaveType: "",
  durationType: "FULL_DAY",
  startDate: "",
  endDate: "",
  reason: "",
};

export default function LeaveForm({
  config,
  today,
  syncTime,
  onSubmitted,
  refresh,
  revision,
}) {
  const [form, setForm] = useState(empty);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const active = useRef(null);
  const problem = config
    ? validation(form, config, today)
    : "Leave types are required to apply.";
  // A cancellation can change the balance while an application is being drafted.
  const current =
    preview && preview.revision === revision && preview.date === today;
  const ready = current && !problem && canSubmit(preview, form, today);
  const half = form.durationType !== "FULL_DAY";

  useEffect(() => () => active.current?.abort(), []);

  function edit(next) {
    if (busy === "submit") return;
    active.current?.abort();
    active.current = null;
    setBusy("");
    setPreview(null);
    setError("");
    setForm(next);
  }

  function change({ target: { name, value } }) {
    const next = { ...form, [name]: value };
    if (next.durationType !== "FULL_DAY") next.endDate = next.startDate;
    edit(next);
  }

  async function run(submitting) {
    if (active.current || problem || (submitting && !ready)) return;
    if (
      submitting &&
      getOrganizationDate(
        new Date(
          Date.parse(preview.result.serverTime) +
            performance.now() -
            preview.received,
        ),
      ) !== today
    ) {
      setPreview(null);
      setError("The date changed. Preview your request again.");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const payload = application(form);
    setBusy(submitting ? "submit" : "preview");
    setError("");
    setPreview(null);
    try {
      if (submitting) {
        const { request } = await submitLeave(payload);
        if (signal.aborted) return;
        setForm(empty);
        onSubmitted(request.year);
        toast.success(
          "Leave request submitted. Showing " + request.year + " history.",
        );
      } else {
        const result = await previewLeave(payload, { signal });
        if (signal.aborted) return;
        syncTime(result.serverTime);
        setPreview({
          revision,
          key: JSON.stringify(payload),
          result,
          received: performance.now(),
          date: getOrganizationDate(new Date(result.serverTime)),
        });
      }
    } catch (failure) {
      if (signal.aborted) return;
      setError(leaveError(failure, submitting));
      if (submitting) refresh();
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy("");
      }
    }
  }

  const field = "block text-xs font-semibold text-text-primary space-y-1.5";
  return (
    <section className="min-w-0 p-6 border shadow-sm lg:col-span-5 rounded-2xl bg-card border-border">
      <div className="flex items-center gap-2 mb-1">
        <CalendarPlus size={18} className="text-secondary" />
        <h2 className="text-lg font-bold text-text-primary">Apply Leave</h2>
      </div>
      <p className="mb-4 text-xs text-text-secondary">
        Preview your dates and balance before sending a request.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(false);
        }}
        className="space-y-4"
      >
        <fieldset
          disabled={!config || busy === "submit"}
          className="min-w-0 space-y-4"
        >
          <label className={field}>
            <span>Leave Type</span>
            <select
              className={control}
              name="leaveType"
              required
              value={form.leaveType}
              onChange={change}
            >
              <option value="">Select leave type</option>
              {config?.leaveTypes.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            <span>Duration</span>
            <select
              className={control}
              name="durationType"
              value={form.durationType}
              onChange={change}
            >
              {config?.durationTypes.map((code) => (
                <option key={code} value={code}>
                  {label(code)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {["startDate", "endDate"].map((name) => (
              <label key={name} className={field + " min-w-0"}>
                <span>{name === "startDate" ? "From Date" : "To Date"}</span>
                <input
                  className={control}
                  name={name}
                  type="date"
                  required
                  value={form[name]}
                  disabled={half && name === "endDate"}
                  onChange={change}
                />
              </label>
            ))}
          </div>
          <label className={field}>
            <span>Reason</span>
            <textarea
              name="reason"
              required
              rows={3}
              value={form.reason}
              onChange={change}
              placeholder="Brief reason for leave..."
              className={control + " resize-y"}
            />
          </label>
          <p aria-live="polite" className="text-xs text-text-secondary">
            {problem || "Dates follow organization time (IST)."}
          </p>
          <div className="flex items-center gap-4">
            <button
              type="submit"
              className={action + " flex-1"}
              disabled={Boolean(problem || busy)}
            >
              {busy === "preview" ? "Checking..." : "Preview Leave"}
            </button>
            <button
              type="button"
              className="text-sm underline text-primary"
              onClick={() => edit(empty)}
            >
              Reset
            </button>
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        {current && <LeavePreview result={preview.result} />}
        {preview && !current && (
          <p role="status" className="text-sm text-text-secondary">
            Your date or leave information changed. Preview again before
            submitting.
          </p>
        )}
        <button
          type="button"
          className={action + " w-full"}
          disabled={!ready || Boolean(busy)}
          onClick={() => run(true)}
        >
          {busy === "submit" ? "Submitting..." : "Submit Leave Request"}
        </button>
      </form>
    </section>
  );
}
