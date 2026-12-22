import { useState } from "react";
import { Lock, Pencil } from "lucide-react";
import { fieldValue, profileSections } from "@/employee/profile/profileFields";
import ProfileForm from "@/employee/profile/components/ProfileForm";

export default function ProfileDetails({ details, onSave, saving, canEdit }) {
  const [editing, setEditing] = useState(false);

  async function save(updates) {
    const errors = await onSave(updates);
    if (!errors) setEditing(false);
    return errors;
  }

  return (
    <>
      {canEdit && editing ? (
        <ProfileForm
          details={details}
          onSave={save}
          saving={saving}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          {canEdit && (
            <div className="flex justify-end mb-4">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 shadow-sm cursor-pointer rounded-xl bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
              >
                <Pencil size={16} />
                <span>Edit Profile</span>
              </button>
            </div>
          )}
          {profileSections.map(({ title, fields }) => (
            <fieldset key={title} className="min-w-0 mb-6">
              <legend className="w-full pb-2 mb-4 text-sm font-semibold border-b border-border text-primary">
                {title}
              </legend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {fields.map(({ key, label, icon: Icon, wide }) => (
                  <div
                    key={key}
                    className={`p-3.5 border rounded-xl bg-background border-border ${wide ? "sm:col-span-2" : ""}`}
                  >
                    <p className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
                      <Icon size={13} className="text-secondary" />
                      {label}
                    </p>
                    <p className="mt-1 text-sm font-semibold whitespace-pre-wrap wrap-break-word text-text-primary">
                      {fieldValue(details, key) || "Not provided"}
                    </p>
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
        </>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[
          ["Employee ID", details.employeeCode],
          ["Designation", details.designation || "Not provided"],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="flex items-center gap-1.5 mb-2 text-sm font-semibold text-text-primary">
              {label}
              <Lock size={14} className="text-text-muted" />
            </p>
            <p className="px-4 py-2.5 wrap-anywhere text-sm border rounded-xl bg-background border-border text-text-secondary">
              {value}
            </p>
          </div>
        ))}
      </div>
    </>
  );
}
