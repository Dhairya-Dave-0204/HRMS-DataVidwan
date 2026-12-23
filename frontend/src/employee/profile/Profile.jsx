import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { ArrowLeft, KeyRound } from "lucide-react";

import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";

import {
  ProfileDetails,
  ProfileSummary,
} from "@/employee/profile/components/profileComponent.index";

import {
  getProfile,
  updateProfile,
} from "@/employee/profile/services/profileService";

function checkProfile(profile, employeeId) {
  const contact = profile?.emergencyContact;
  if (
    !employeeId ||
    profile?.id !== employeeId ||
    !["firstName", "lastName", "employeeCode", "email"].every(
      (key) => typeof profile[key] === "string" && profile[key].trim(),
    ) ||
    !Array.isArray(profile.roles) ||
    profile.roles.some((role) => typeof role !== "string") ||
    ["dateOfBirth", "phoneNumber", "bio", "address", "designation"].some(
      (key) => profile[key] != null && typeof profile[key] !== "string",
    ) ||
    (contact != null &&
      ["name", "relationship", "phoneNumber"].some(
        (key) => typeof contact[key] !== "string",
      ))
  )
    throw new Error("Invalid profile response.");
  return profile;
}

function failureMessage(error, action) {
  const status = error.response?.status;
  if (status === 403)
    return "You do not have permission to " + action + " this profile.";
  if (status === 503)
    return "Profile service temporarily unavailable. Try again later.";
  if (status === 404) return "Employee profile unavailable. Contact HR.";
  if (!status && error.request)
    return "Connection interrupted. Check your network and try again.";
  return "Unable to " + action + " your profile. Please try again.";
}

export default function Profile() {
  const { user } = useAuth();
  if (!hasPermission(user, PERMISSIONS.PROFILE_READ_OWN)) return null;
  return (
    <ProfileOverview
      key={user.id}
      employeeId={user.employee.id}
      canEdit={hasPermission(user, PERMISSIONS.PROFILE_UPDATE_OWN)}
    />
  );
}

function ProfileOverview({ employeeId, canEdit }) {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const lifetime = useRef(null);
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    lifetime.current = signal;
    getProfile({ signal })
      .then((result) => {
        if (!signal.aborted) setProfile(checkProfile(result, employeeId));
      })
      .catch((error) => {
        if (!signal.aborted) setError(failureMessage(error, "load"));
      });
    return () => controller.abort();
  }, [employeeId, attempt]);

  async function save(updates) {
    if (!canEdit || submitting.current) return {};
    submitting.current = true;
    setSaving(true);
    const signal = lifetime.current;
    try {
      const result = checkProfile(await updateProfile(updates), employeeId);
      if (updates.firstName || updates.lastName) {
        // A completed save still affects the shared identity after navigation.
        refreshUser().catch(() => {
          if (!signal.aborted) {
            toast.success(
              "Profile saved. Reload the workspace to refresh your displayed name.",
              {
                id: "profile-save",
                duration: 7000,
              },
            );
          }
        });
      }
      if (signal.aborted) return {};
      setProfile(result);
      toast.success("Profile saved.", { id: "profile-save" });
    } catch (error) {
      if (signal.aborted) return {};
      const { status, data } = error.response ?? {};
      if ([400, 422].includes(status) && Array.isArray(data?.errors)) {
        const errors = {
          form: "Please check your profile details and try again.",
        };
        for (const issue of data.errors) {
          if (typeof issue?.message === "string") {
            const key =
              issue.field === "emergencyContact"
                ? "emergencyContact.name"
                : issue.field;
            errors[key] = issue.message;
          }
        }
        return errors;
      }
      return { form: failureMessage(error, "save") };
    } finally {
      submitting.current = false;
      if (!signal.aborted) setSaving(false);
    }
  }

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
        {error ? (
          <div role="alert">
            <p>{error}</p>
            <button
              type="button"
              className="mt-3 font-semibold text-primary"
              onClick={() => {
                setError("");
                setAttempt((value) => value + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : profile ? (
          <>
            <ProfileSummary profile={profile} />
            <ProfileDetails
              details={profile}
              onSave={save}
              saving={saving}
              canEdit={canEdit}
            />
          </>
        ) : (
          <p role="status" className="text-sm text-text-secondary">
            Loading profile...
          </p>
        )}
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
