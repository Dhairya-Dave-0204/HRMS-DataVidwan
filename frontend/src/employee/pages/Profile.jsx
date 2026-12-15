import { useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  Sun,
  Trash2,
  UserCircle,
} from "lucide-react";
import { useAuth } from "@/core/auth/useAuth";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export default function Profile() {
  const navigate = useNavigate();
  const { user, theme, setTheme, updateAvatar, changePassword } = useAuth();
  const fileInputRef = useRef(null);

  const currentPwId = useId();
  const newPwId = useId();
  const confirmPwId = useId();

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
        updateAvatar(reader.result);
        toast.success("Profile picture updated.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    updateAvatar("");
    toast.success("Profile picture removed.");
  };

  const handleThemeSelect = (nextTheme) => {
    setTheme(nextTheme);
    toast.success(`Switched to ${nextTheme === "dark" ? "Dark" : "Light"} theme`);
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
            Manage your profile picture, theme preference, and password.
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

      {/* Profile Picture & Locked Identity Fields */}
      <section className="p-6 border shadow-sm rounded-2xl bg-card border-border">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between pb-6 mb-6 border-b border-border">
          <div className="flex items-center gap-4">
            <div className="relative flex items-center justify-center w-20 h-20 overflow-hidden border-2 rounded-full border-secondary/40 bg-accent-background text-secondary shrink-0">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user?.name || "Profile"}
                  className="object-cover w-full h-full"
                />
              ) : (
                <UserCircle size={48} />
              )}
            </div>

            <div>
              <h2 className="text-lg font-bold text-text-primary">
                {user?.name || "Demo Employee"}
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
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
            >
              <Camera size={16} />
              <span>Change Picture</span>
            </button>

            {user?.avatar && (
              <button
                type="button"
                onClick={handleRemoveAvatar}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer border-error/30 text-error hover:bg-error hover:text-white active:scale-95"
              >
                <Trash2 size={15} />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>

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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Theme Selector (Light / Dark) */}
        <section className="p-6 border shadow-sm rounded-2xl bg-card border-border">
          <h3 className="text-lg font-bold text-text-primary">Theme Mode</h3>
          <p className="mt-1 mb-5 text-sm text-text-secondary">
            Switch between Light and Dark appearance for your workspace.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleThemeSelect("light")}
              aria-pressed={theme === "light"}
              className={`group flex flex-col items-center gap-2.5 p-4 border rounded-xl transition-all duration-200 cursor-pointer active:scale-95 ${
                theme === "light"
                  ? "border-secondary ring-2 ring-secondary/20 bg-accent-background text-secondary shadow-sm"
                  : "border-border bg-background text-text-secondary hover:border-secondary/60"
              }`}
            >
              <Sun
                size={24}
                className="transition-transform duration-300 group-hover:rotate-12"
              />
              <span className="text-sm font-semibold">Light</span>
            </button>

            <button
              type="button"
              onClick={() => handleThemeSelect("dark")}
              aria-pressed={theme === "dark"}
              className={`group flex flex-col items-center gap-2.5 p-4 border rounded-xl transition-all duration-200 cursor-pointer active:scale-95 ${
                theme === "dark"
                  ? "border-secondary ring-2 ring-secondary/20 bg-accent-background text-secondary shadow-sm"
                  : "border-border bg-background text-text-secondary hover:border-secondary/60"
              }`}
            >
              <Moon
                size={24}
                className="transition-transform duration-300 group-hover:-rotate-12"
              />
              <span className="text-sm font-semibold">Dark</span>
            </button>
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

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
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
    </div>
  );
}
