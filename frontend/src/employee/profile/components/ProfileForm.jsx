import { useId, useState } from "react";
import { Calendar, Check, Phone, User } from "lucide-react";

export default function ProfileForm({ details, onPreview, onCancel }) {
  const nameId = useId();
  const dobId = useId();
  const mobileId = useId();
  const [profileError, setProfileError] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = data.get("name").trim();
    const mobile = data.get("mobile").trim();
    if (name.length < 2) {
      setProfileError("Profile name must be at least 2 characters.");
      return;
    }
    if (!/^\d{10,15}$/.test(mobile.replace(/\D/g, ""))) {
      setProfileError("Please enter a valid mobile number (10-15 digits).");
      return;
    }
    onPreview({ name, dob: data.get("dob"), mobile });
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor={nameId}
            className="flex items-center gap-1.5 mb-1.5 text-xs font-semibold text-text-primary"
          >
            <User size={14} className="text-secondary" />
            <span>Profile Name</span>
          </label>
          <input
            id={nameId}
            type="text"
            name="name"
            defaultValue={details.name}
            required
            placeholder="Enter full name"
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-card border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div>
          <label
            htmlFor={dobId}
            className="flex items-center gap-1.5 mb-1.5 text-xs font-semibold text-text-primary"
          >
            <Calendar size={14} className="text-secondary" />
            <span>Date of Birth (DOB)</span>
          </label>
          <input
            id={dobId}
            type="date"
            name="dob"
            defaultValue={details.dob}
            required
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-card border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div>
          <label
            htmlFor={mobileId}
            className="flex items-center gap-1.5 mb-1.5 text-xs font-semibold text-text-primary"
          >
            <Phone size={14} className="text-secondary" />
            <span>Mobile Number</span>
          </label>
          <input
            id={mobileId}
            type="tel"
            name="mobile"
            defaultValue={details.mobile}
            required
            placeholder="e.g. +91 98765 43210"
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-card border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>
      </div>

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
