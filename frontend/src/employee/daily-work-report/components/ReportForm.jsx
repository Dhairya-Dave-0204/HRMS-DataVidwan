import { useId } from "react";
import { sections, keys, stamp } from "../utils/reports";

export default function ReportForm({
  values,
  onChange,
  disabled,
  errors = {},
}) {
  const prefix = useId();
  return (
    <fieldset className="min-w-0 grid gap-4 sm:grid-cols-2" disabled={disabled}>
      <legend className="sr-only">Daily work report sections</legend>
      {keys.map((key) => {
        const id = prefix + key;
        const [label, placeholder] = sections[key];
        return (
          <div className="min-w-0" key={key}>
            <label
              className="block text-sm font-semibold text-text-primary mb-1.5"
              htmlFor={id}
            >
              {label}
            </label>
            <textarea
              id={id}
              rows={4}
              className="block w-full resize-y rounded-xl border border-border bg-background p-3 text-sm text-text-primary focus:outline-secondary disabled:opacity-70"
              placeholder={placeholder}
              maxLength={2000}
              value={values[key]}
              onChange={(e) => onChange({ ...values, [key]: e.target.value })}
              aria-invalid={!!errors[key]}
              aria-describedby={id + "-count"}
            />
            <div
              role={errors[key] ? "alert" : undefined}
              className="text-xs mt-1 text-right text-text-secondary"
              id={id + "-count"}
            >
              {errors[key]} {values[key].length.toLocaleString("en-IN")} / 2,000
            </div>
          </div>
        );
      })}
      {errors.form && (
        <p role="alert" className="text-error sm:col-span-2">
          {errors.form}
        </p>
      )}
    </fieldset>
  );
}

export function ReportContent({ row }) {
  return (
    <div className="space-y-3 text-sm break-words [overflow-wrap:anywhere]">
      <p className="font-semibold text-secondary">
        {row.reportDate} · {row.status === "DRAFT" ? "Draft" : "Submitted"}
      </p>
      {keys.map((k) => (
        <div key={k}>
          <h4 className="font-semibold text-text-primary">{sections[k][0]}</h4>
          <p className="whitespace-pre-wrap">{row[k] || "—"}</p>
        </div>
      ))}
      <p>Updated {stamp(row.updatedAt)}</p>
      {row.submittedAt && <p>Submitted {stamp(row.submittedAt)}</p>}
      {row.managerFeedback && (
        <section className="rounded-xl bg-background p-4">
          <h4 className="font-semibold text-primary">Manager feedback</h4>
          <p className="whitespace-pre-wrap">{row.managerFeedback.remarks}</p>
          <p className="text-xs mt-2">
            Reviewed {stamp(row.managerFeedback.reviewedAt)}
          </p>
        </section>
      )}
    </div>
  );
}
