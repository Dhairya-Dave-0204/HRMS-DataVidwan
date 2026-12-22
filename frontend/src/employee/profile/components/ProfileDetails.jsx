import { useState } from "react";
import { Calendar, Lock, Pencil, Phone, User } from "lucide-react";

import { ProfileForm } from "@/employee/profile/components/profileComponent.index";

const fields = [
  { key: "name", label: "Profile Name", icon: User },
  { key: "dob", label: "Date of Birth", icon: Calendar },
  { key: "mobile", label: "Mobile Number", icon: Phone },
];

export default function ProfileDetails({ name, employeeCode, roles, canEdit }) {
  const [details, setDetails] = useState({ name, dob: "", mobile: "" });
  const [editing, setEditing] = useState(false);

  function preview(next) {
    setDetails(next);
    setEditing(false);
  }

  return (
    <>
      {canEdit && editing ? (
        <ProfileForm
          details={details}
          onPreview={preview}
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
          <div className="grid grid-cols-1 gap-4 mb-6 sm:grid-cols-3">
            {fields.map(({ key, label, icon: Icon }) => (
              <div
                key={key}
                className="p-3.5 border rounded-xl bg-background border-border"
              >
                <p className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
                  <Icon size={13} className="text-secondary" />
                  {label}
                </p>
                <p className="mt-1 text-sm font-semibold wrap-break-word text-text-primary">
                  {details[key] || "Not provided"}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[
          ["Employee ID", employeeCode],
          ["Roles", roles.join(", ")],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="flex items-center gap-1.5 mb-2 text-sm font-semibold text-text-primary">
              {label}
              <Lock size={14} className="text-text-muted" />
            </p>
            <p className="px-4 py-2.5 text-sm border rounded-xl bg-background border-border text-text-secondary">
              {value}
            </p>
          </div>
        ))}
      </div>
    </>
  );
}
