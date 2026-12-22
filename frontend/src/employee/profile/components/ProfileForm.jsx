import { useId, useState } from "react";
import { Check } from "lucide-react";
import { profileSections } from "@/employee/profile/profileFields";

function validPhone(value) {
  return /^\+?[\d ()-]+$/.test(value) && /^\d{10,15}$/.test(value.replace(/\D/g, ""));
}

export default function ProfileForm({ details, onPreview, onCancel }) {
  const id = useId();
  const [profileError, setProfileError] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = Object.fromEntries(
      Array.from(data, ([key, value]) => [key, value.trim()]),
    );
    if (!next.firstName || !next.lastName) {
      setProfileError("Enter both your first and last name.");
      return;
    }
    if (!validPhone(next.mobile)) {
      setProfileError("Enter a phone number with 10 to 15 digits.");
      return;
    }
    const contact = [next.emergencyName, next.emergencyRelation, next.emergencyPhone];
    if (contact.some(Boolean) && !contact.every(Boolean)) {
      setProfileError("Include the emergency contact's name, relationship and number, or leave all three blank.");
      return;
    }
    if (next.emergencyPhone && !validPhone(next.emergencyPhone)) {
      setProfileError("Enter an emergency contact number with 10 to 15 digits.");
      return;
    }
    onPreview(next);
  }

  return (
    <form
      onSubmit={handleSubmit}
      onChange={() => setProfileError("")}
      className="p-5 mb-6 space-y-5 border rounded-2xl bg-background border-border"
    >
      <div>
        <h3 className="text-base font-bold text-text-primary">
          Edit Profile Details
        </h3>
        <p className="text-xs text-text-secondary">
          Preview only. Changes reset when you leave this page.
        </p>
      </div>
      {profileSections.map(({ title, fields }) => (
        <fieldset key={title} className="min-w-0 mb-6">
          <legend className="w-full pb-2 mb-4 text-sm font-semibold border-b border-border text-primary">
            {title}
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map(({ key, label, icon: Icon, wide, multiline, ...attributes }) => {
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
                    defaultValue={details[key] ?? ""}
                    className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-card border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                  />
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      {profileError && (
        <p
          role="alert"
          className="px-3 py-2 text-xs text-red-600 border border-red-200 rounded-lg bg-red-50"
        >
          {profileError}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-semibold transition-all duration-200 border cursor-pointer rounded-xl bg-card border-border text-text-secondary hover:text-text-primary active:scale-95"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
        >
          <Check size={16} />
          <span>Preview Changes</span>
        </button>
      </div>
    </form>
  );
}
