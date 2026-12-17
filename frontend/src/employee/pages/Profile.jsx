import { useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  Phone,
  Trash2,
  User,
  UserCircle,
  X,
} from "lucide-react";
import { useAuth } from "@/core/auth/useAuth";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const PROFILE_DETAILS_KEY = "hrms_demo_profile_details";

function readProfileDetails(user) {
  const defaults = {
    name: user?.name || "Demo Employee",
    dob: "1998-05-14",
    mobile: "+91 98765 43210",
  };

  try {
    const raw = localStorage.getItem(PROFILE_DETAILS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      name: parsed.name || defaults.name,
      dob: parsed.dob ?? defaults.dob,
      mobile: parsed.mobile ?? defaults.mobile,
    };
  } catch {
    return defaults;
  }
}

export default function Profile() {
  const navigate = useNavigate();
  const { user, updateAvatar, changePassword } = useAuth();
  const fileInputRef = useRef(null);

  const nameId = useId();
  const dobId = useId();
  const mobileId = useId();
  const currentPwId = useId();
  const newPwId = useId();
  const confirmPwId = useId();

  const [profileDetails, setProfileDetails] = useState(() =>
    readProfileDetails(user),
  );
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [draftProfile, setDraftProfile] = useState(() =>
    readProfileDetails(user),
  );
  const [draftAvatar, setDraftAvatar] = useState(user?.avatar || "");
  const [profileError, setProfileError] = useState("");

  const [passwords, setPasswords] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [visibility, setVisibility] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  const [passwordError, setPasswordError] = useState("");

  const openEditProfile = () => {
    setDraftProfile(profileDetails);
    setDraftAvatar(user?.avatar || "");
    setProfileError("");
    setIsEditingProfile(true);
  };

  const cancelEditProfile = () => {
    setDraftProfile(profileDetails);
    setDraftAvatar(user?.avatar || "");
    setProfileError("");
    setIsEditingProfile(false);
  };

  const handleDraftChange = (e) => {
    if (profileError) setProfileError("");
    setDraftProfile((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a valid image file.");
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Profile picture must be under 2 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDraftAvatar(reader.result);
        toast.success("Picture selected. Click Save Changes to apply.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setDraftAvatar("");
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    setProfileError("");

    const trimmedName = draftProfile.name.trim();
    const trimmedMobile = draftProfile.mobile.trim();
    const digitsOnly = trimmedMobile.replace(/\D/g, "");

    if (trimmedName.length < 2) {
      const msg = "Profile name must be at least 2 characters.";
      setProfileError(msg);
      toast.error(msg);
      return;
    }

    if (!draftProfile.dob) {
      const msg = "Please select a valid date of birth.";
      setProfileError(msg);
      toast.error(msg);
      return;
    }

    if (digitsOnly.length < 10 || digitsOnly.length > 15) {
      const msg = "Please enter a valid mobile number (10-15 digits).";
      setProfileError(msg);
      toast.error(msg);
      return;
    }

    const updated = {
      name: trimmedName,
      dob: draftProfile.dob,
      mobile: trimmedMobile,
    };

    localStorage.setItem(PROFILE_DETAILS_KEY, JSON.stringify(updated));
    setProfileDetails(updated);

    if (draftAvatar !== (user?.avatar || "")) {
      updateAvatar(draftAvatar);
    }

    setIsEditingProfile(false);
    toast.success("Profile updated successfully.");
  };

  const handlePasswordChange = (e) => {
    if (passwordError) setPasswordError("");
    setPasswords((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    setPasswordError("");

    if (passwords.newPassword !== passwords.confirmPassword) {
      const msg = "New password and confirmation do not match.";
      setPasswordError(msg);
      toast.error(msg);
      return;
    }

    try {
      changePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswords({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
      toast.success("Password changed successfully.");
    } catch (err) {
      const msg = err?.message || "Unable to change password.";
      setPasswordError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">My Profile</h1>
          <p className="text-sm text-text-secondary">
            Manage your profile details, picture, and password.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/employee/dashboard")}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {/* Profile Summary, Edit Profile & Locked Identity Fields */}
      <section className="p-6 border shadow-sm rounded-2xl bg-card border-border">
        <div className="flex flex-col gap-6 pb-6 mb-6 border-b sm:flex-row sm:items-center sm:justify-between border-border">
          <div className="flex items-center gap-4">
            <div className="relative flex items-center justify-center w-20 h-20 overflow-hidden border-2 rounded-full border-secondary/40 bg-accent-background text-secondary shrink-0">
              {(isEditingProfile ? draftAvatar : user?.avatar) ? (
                <img
                  src={isEditingProfile ? draftAvatar : user?.avatar}
                  alt={profileDetails.name}
                  className="object-cover w-full h-full"
                />
              ) : (
                <UserCircle size={48} />
              )}
            </div>

            <div>
              <h2 className="text-lg font-bold text-text-primary">
                {profileDetails.name}
              </h2>
              <p className="text-sm text-text-secondary">
                {user?.email || "demo@datavidwan.com"}
              </p>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 mt-1.5 text-xs font-semibold rounded-full bg-accent-background text-secondary">
                {user?.role || "Employee"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isEditingProfile ? (
              <button
                type="button"
                onClick={openEditProfile}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
              >
                <Pencil size={16} />
                <span>Edit Profile</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={cancelEditProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-error/50 hover:text-error active:scale-95"
              >
                <X size={16} />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>

        {isEditingProfile ? (
          <form
            onSubmit={handleSaveProfile}
            className="p-5 mb-6 space-y-5 border rounded-2xl bg-background border-border"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  Edit Profile Details
                </h3>
                <p className="text-xs text-text-secondary">
                  Update your profile name, date of birth, mobile number, and picture.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover active:scale-95"
                >
                  <Camera size={15} />
                  <span>{draftAvatar ? "Change Picture" : "Upload Picture"}</span>
                </button>

                {draftAvatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-all duration-200 border rounded-xl cursor-pointer border-error/30 text-error hover:bg-error hover:text-white active:scale-95"
                  >
                    <Trash2 size={14} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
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
                  value={draftProfile.name}
                  onChange={handleDraftChange}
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
                  value={draftProfile.dob}
                  onChange={handleDraftChange}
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
                  value={draftProfile.mobile}
                  onChange={handleDraftChange}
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
                onClick={cancelEditProfile}
                className="px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-card border-border text-text-secondary hover:text-text-primary active:scale-95"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
              >
                <Check size={16} />
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 gap-4 mb-6 sm:grid-cols-3">
            <div className="p-3.5 border rounded-xl bg-background border-border">
              <p className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
                <User size={13} className="text-secondary" />
                <span>Profile Name</span>
              </p>
              <p className="mt-1 text-sm font-semibold text-text-primary">
                {profileDetails.name}
              </p>
            </div>

            <div className="p-3.5 border rounded-xl bg-background border-border">
              <p className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
                <Calendar size={13} className="text-secondary" />
                <span>Date of Birth</span>
              </p>
              <p className="mt-1 text-sm font-semibold text-text-primary">
                {profileDetails.dob}
              </p>
            </div>

            <div className="p-3.5 border rounded-xl bg-background border-border">
              <p className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
                <Phone size={13} className="text-secondary" />
                <span>Mobile Number</span>
              </p>
              <p className="mt-1 text-sm font-semibold text-text-primary">
                {profileDetails.mobile}
              </p>
            </div>
          </div>
        )}

        {/* Read-only Role & Employee ID */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="flex items-center gap-1.5 mb-2 text-sm font-semibold text-text-primary">
              <span>Employee ID</span>
              <Lock size={14} className="text-text-muted" />
            </label>
            <input
              type="text"
              value={user?.employeeId || "DV-EMP-001"}
              readOnly
              disabled
              className="w-full px-4 py-2.5 text-sm border rounded-xl cursor-not-allowed bg-background border-border text-text-secondary opacity-85"
            />
            <p className="mt-1.5 text-xs text-text-muted">
              Read-only — Employee ID cannot be changed.
            </p>
          </div>

          <div>
            <label className="flex items-center gap-1.5 mb-2 text-sm font-semibold text-text-primary">
              <span>Role</span>
              <Lock size={14} className="text-text-muted" />
            </label>
            <input
              type="text"
              value={user?.role || "Employee"}
              readOnly
              disabled
              className="w-full px-4 py-2.5 text-sm border rounded-xl cursor-not-allowed bg-background border-border text-text-secondary opacity-85"
            />
            <p className="mt-1.5 text-xs text-text-muted">
              Read-only — Role is managed by administrators.
            </p>
          </div>
        </div>
      </section>

      {/* Change Password Form */}
      <section className="p-6 border shadow-sm rounded-2xl bg-card border-border">
        <div className="flex items-center gap-2 mb-1">
          <KeyRound size={18} className="text-secondary" />
          <h3 className="text-lg font-bold text-text-primary">
            Change Password
          </h3>
        </div>
        <p className="mb-5 text-sm text-text-secondary">
          Update your password for demo login access.
        </p>

        <form onSubmit={handlePasswordSubmit} className="max-w-lg space-y-4">
            <div>
              <label
                htmlFor={currentPwId}
                className="block mb-1.5 text-xs font-semibold text-text-primary"
              >
                Current Password
              </label>
              <div className="relative">
                <input
                  id={currentPwId}
                  type={visibility.current ? "text" : "password"}
                  name="currentPassword"
                  value={passwords.currentPassword}
                  onChange={handlePasswordChange}
                  required
                  placeholder="Enter current password"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setVisibility((v) => ({ ...v, current: !v.current }))
                  }
                  aria-label="Toggle current password visibility"
                  className="absolute -translate-y-1/2 right-3 top-1/2 text-text-muted hover:text-text-primary"
                >
                  {visibility.current ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor={newPwId}
                className="block mb-1.5 text-xs font-semibold text-text-primary"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id={newPwId}
                  type={visibility.next ? "text" : "password"}
                  name="newPassword"
                  value={passwords.newPassword}
                  onChange={handlePasswordChange}
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                />
                <button
                  type="button"
                  onClick={() => setVisibility((v) => ({ ...v, next: !v.next }))}
                  aria-label="Toggle new password visibility"
                  className="absolute -translate-y-1/2 right-3 top-1/2 text-text-muted hover:text-text-primary"
                >
                  {visibility.next ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor={confirmPwId}
                className="block mb-1.5 text-xs font-semibold text-text-primary"
              >
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  id={confirmPwId}
                  type={visibility.confirm ? "text" : "password"}
                  name="confirmPassword"
                  value={passwords.confirmPassword}
                  onChange={handlePasswordChange}
                  required
                  minLength={6}
                  placeholder="Re-enter new password"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setVisibility((v) => ({ ...v, confirm: !v.confirm }))
                  }
                  aria-label="Toggle confirm password visibility"
                  className="absolute -translate-y-1/2 right-3 top-1/2 text-text-muted hover:text-text-primary"
                >
                  {visibility.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {passwordError && (
              <p
                role="alert"
                className="px-3 py-2 text-xs text-red-600 border border-red-200 rounded-lg bg-red-50"
              >
                {passwordError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
            >
              Update Password
            </button>
          </form>
      </section>
    </div>
  );
}
