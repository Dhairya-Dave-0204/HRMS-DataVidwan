import { useId, useState } from "react";
import { Check } from "lucide-react";

import {
  fieldValue,
  prepareUpdates,
  profileSections,
} from "@/employee/profile/profileFields";

export default function ProfileForm({ details, onSave, saving, onCancel }) {
  const id = useId();
  const [errors, setErrors] = useState({});

  // The mounted inputs hold the draft until save or cancellation.
  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const { updates, errors } = prepareUpdates(
      details,
      new FormData(event.currentTarget),
    );
    if (Object.keys(errors).length) return setErrors(errors);
    if (!Object.keys(updates).length) {
      setErrors({ form: "There are no changes to save." });
      return;
    }
    setErrors({});
    const failure = await onSave(updates);
    if (failure) setErrors(failure);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      onChange={({ target }) =>
        setErrors((previous) => ({
          ...previous,
          form: undefined,
          [target.name]: undefined,
        }))
      }
      className="p-5 mb-6 space-y-5 border rounded-2xl bg-background border-border"
    >
      <div>
        <h3 className="text-base font-bold text-text-primary">
          Edit Profile Details
        </h3>
        <p className="text-xs text-text-secondary">
          Leave all three emergency contact fields blank to remove the contact.
        </p>
      </div>
      {profileSections.map(({ title, fields }) => (
        <fieldset disabled={saving} key={title} className="min-w-0 mb-6">
          <legend className="w-full pb-2 mb-4 text-sm font-semibold border-b border-border text-primary">
            {title}
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map(
              ({ key, label, icon: Icon, wide, multiline, ...attributes }) => {
                const Field = multiline ? "textarea" : "input";
                const fieldId = id + "-" + key;
                return (
                  <div key={key} className={wide ? "sm:col-span-2" : undefined}>
                    <label
                      htmlFor={fieldId}
                      className="flex items-center gap-1.5 mb-1.5 text-xs font-semibold text-text-primary"
                    >
                      <Icon size={14} className="text-secondary" />
                      {label}
                    </label>
                    <Field
                      {...attributes}
                      id={fieldId}
                      name={key}
                      rows={multiline ? 4 : undefined}
                      defaultValue={fieldValue(details, key) ?? ""}
                      aria-invalid={Boolean(errors[key])}
                      aria-describedby={
                        errors[key] ? fieldId + "-error" : undefined
                      }
                      className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-card border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                    />
                    {key === "bio" && (
                      <p className="mt-1 text-xs text-text-secondary">
                        Your bio is visible to colleagues in the Employee
                        Directory.
                      </p>
                    )}
                    {errors[key] && (
                      <p
                        id={fieldId + "-error"}
                        role="alert"
                        className="mt-1 text-xs text-red-600"
                      >
                        {errors[key]}
                      </p>
                    )}
                  </div>
                );
              },
            )}
          </div>
        </fieldset>
      ))}

      {errors.form && (
        <p
          role="alert"
          className="px-3 py-2 text-xs text-red-600 border border-red-200 rounded-lg bg-red-50"
        >
          {errors.form}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2.5">
        <button
          disabled={saving}
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-semibold transition-all duration-200 border cursor-pointer rounded-xl bg-card border-border text-text-secondary hover:text-text-primary active:scale-95"
        >
          Cancel
        </button>
        <button
          disabled={saving}
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
        >
          <Check size={16} />
          <span>{saving ? "Saving..." : "Save Changes"}</span>
        </button>
      </div>
    </form>
  );
}
