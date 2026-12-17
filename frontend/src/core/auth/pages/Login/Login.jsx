import { useState, useId } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "@/core/auth/useAuth";

export default function Login({ onSubmit }) {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading, isDemoEnabled, demoCredentials, login } =
    useAuth();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const emailId = useId();
  const passwordId = useId();

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/employee/dashboard" replace />;
  }

  const update = (e) => {
    if (error) setError("");
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const fillDemoCredentials = () => {
    if (!demoCredentials) return;
    setError("");
    setForm({
      email: demoCredentials.email,
      password: demoCredentials.password,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");

    if (onSubmit) {
      onSubmit(form);
      return;
    }

    try {
      login(form);
      sessionStorage.removeItem("hrms_today_task_popup_shown");
      toast.success("Logged in with demo credentials");
      navigate("/employee/dashboard", { replace: true });
    } catch (err) {
      const message = err?.message || "Unable to login.";
      setError(message);
      toast.error(message);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen px-4 py-10 bg-background">
      {/* Login Card */}
      <div className="w-full max-w-md p-6 border shadow-xl bg-card border-border rounded-2xl sm:p-9">
        {/* Brand Header */}
        <div className="mb-8 text-center">
          <div className="flex justify-center mb-5">
            <div className="flex items-center justify-center w-16 h-16 shadow-lg rounded-2xl bg-primary">
              <span className="text-2xl font-bold text-white">DV</span>
            </div>
          </div>

          <h1 className="text-3xl font-bold text-primary">Data Vidwan</h1>
        </div>

        {/* Welcome Section */}
        <div className="mb-7">
          <h2 className="mb-2 text-2xl font-bold text-text-primary">
            Welcome Back!
          </h2>

          <p className="text-sm text-text-secondary">
            Login to your Data Vidwan HRMS account.
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Email */}
          <div>
            <label
              htmlFor={emailId}
              className="block mb-2 text-sm font-semibold text-text-primary"
            >
              Email Address
            </label>

            <input
              id={emailId}
              type="email"
              name="email"
              placeholder="Enter your email"
              autoComplete="username"
              value={form.email}
              onChange={update}
              required
              className="w-full px-4 py-3 transition-all border rounded-lg outline-none bg-surface border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
            />
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor={passwordId}
              className="block mb-2 text-sm font-semibold text-text-primary"
            >
              Password
            </label>

            <div className="relative">
              <input
                id={passwordId}
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                value={form.password}
                onChange={update}
                required
                className="w-full px-4 py-3 pr-20 transition-all border rounded-lg outline-none bg-surface border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute text-sm font-semibold -translate-y-1/2 right-3 top-1/2 text-secondary hover:text-secondary-hover"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {/* Forgot Password */}
          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-sm font-semibold transition text-secondary hover:text-secondary-hover"
            >
              Forgot Password?
            </Link>
          </div>

          {error && (
            <p
              role="alert"
              className="px-3 py-2 text-sm text-red-600 border border-red-200 rounded-lg bg-red-50"
            >
              {error}
            </p>
          )}

          {/* Login Button */}
          <button
            type="submit"
            className="w-full bg-secondary hover:bg-secondary-hover text-white font-semibold py-3.5 rounded-lg shadow-md hover:shadow-lg transition-all duration-200"
          >
            Login →
          </button>
        </form>

        {isDemoEnabled && demoCredentials && (
          <div className="p-3.5 mt-5 border rounded-lg bg-surface border-border">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-text-secondary">
                <p className="font-semibold text-text-primary">Demo Account</p>
                <p>Email: {demoCredentials.email}</p>
                <p>Password: {demoCredentials.password}</p>
              </div>
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="px-3 py-1.5 text-xs font-semibold text-white transition rounded-md shrink-0 bg-primary hover:opacity-90"
              >
                Use Demo
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="pt-5 mt-8 text-center border-t border-border">
          <p className="text-xs text-text-muted">
            © 2026 Data Vidwan. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
