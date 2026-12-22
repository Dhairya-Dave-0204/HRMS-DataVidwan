import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, KeyRound } from "lucide-react";

import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";

import {
  ProfileDetails,
  ProfileSummary,
} from "@/employee/profile/components/profileComponent.index";

export default function Profile() {
  const { user } = useAuth();
  const { employee, email, roles } = user;
  const canEdit = hasPermission(user, PERMISSIONS.PROFILE_UPDATE_OWN);

  return (
    <ProfileOverview
      key={user.id}
      employee={employee}
      email={email}
      roles={roles}
      canEdit={canEdit}
    />
  );
}

function ProfileOverview({ employee, email, roles, canEdit }) {
  const [details, setDetails] = useState({
    firstName: employee.firstName,
    lastName: employee.lastName,
  });
  const names = [details.firstName, details.lastName].filter(Boolean);
  const initials = names.map((name) => Array.from(name)[0]).join("").toUpperCase();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">My Profile</h1>
          <p className="text-sm text-text-secondary">
            View your employee details and account information.
          </p>
        </div>

        <Link
          to="/employee/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border cursor-pointer rounded-xl bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <section className="p-6 border shadow-sm rounded-2xl bg-card border-border">
        <ProfileSummary
          initials={initials}
          name={names.join(" ")}
          email={email}
          roles={roles}
        />
        <ProfileDetails
          details={details}
          onPreview={setDetails}
          employeeCode={employee.employeeCode}
          designation={employee.designation}
          canEdit={canEdit}
        />
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 p-6 border shadow-sm rounded-2xl bg-card border-border">
        <p id="password-status" className="text-sm text-text-secondary">
          Password changes are currently unavailable.
        </p>
        <button
          type="button"
          disabled
          aria-describedby="password-status"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white rounded-xl bg-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          <KeyRound size={16} />
          Change Password
        </button>
      </section>
    </div>
  );
}
