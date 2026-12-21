import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth/useAuth";

function validate({ email, password }) {
  const errors = {};
  if (!email) {
    errors.email = "Email address is required.";
  } else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < 8 || password.length > 20) {
    errors.password = "Password must be 8 to 20 characters.";
  } else if (new TextEncoder().encode(password).length > 72) {
    errors.password = "Password must not exceed 72 bytes.";
  }
  return errors;
}

function loginErrors(error) {
  const { status, data } = error.response ?? {};
  if (status === 400 && Array.isArray(data?.errors)) {
    const fields = {};
    for (const { field, message } of data.errors) {
      if (["email", "password"].includes(field) && typeof message === "string") {
        fields[field] = message;
      }
    }
    if (Object.keys(fields).length) return fields;
  }
  if ([400, 401, 403].includes(status) && typeof data?.message === "string") {
    return { form: data.message };
  }
  if (error.request && !error.response) {
    return { form: "Unable to connect. Check your connection and try again." };
  }
  return { form: "Login is temporarily unavailable. Please try again later." };
}

export default function LoginForm() {
  const { login, isLoading } = useAuth();
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "", form: "" }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isLoading) return;

    const credentials = { email: form.email.trim().toLowerCase(), password: form.password };
    const validationErrors = validate(credentials);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length) return;

    try {
      await login(credentials);
    } catch (error) {
      setErrors(loginErrors(error));
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* Email */}
      <div>
        <label
          htmlFor="email"
          className="block mb-2 text-sm font-semibold text-text-primary"
        >
          Email Address
        </label>

        <input
          id="email"
          type="email"
          name="email"
          placeholder="Enter your email"
          autoComplete="username"
          required
          disabled={isLoading}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "email-error" : undefined}
          value={form.email}
          onChange={handleChange}
          className="w-full px-4 py-3 transition-all border rounded-lg outline-none bg-surface border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />

        {errors.email && (
          <p id="email-error" role="alert" className="mt-1 text-sm text-red-500">
            {errors.email}
          </p>
        )}
      </div>

      {/* Password */}
      <div>
        <label
          htmlFor="password"
          className="block mb-2 text-sm font-semibold text-text-primary"
        >
          Password
        </label>

        <div className="relative">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            name="password"
            placeholder="Enter your password"
            autoComplete="current-password"
            disabled={isLoading}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "password-error" : undefined}
            value={form.password}
            onChange={handleChange}
            required
            className="w-full px-4 py-3 pr-20 transition-all border rounded-lg outline-none bg-surface border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />

          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword(!showPassword)}
            className="absolute text-sm font-semibold -translate-y-1/2 right-3 top-1/2 text-secondary hover:text-secondary-hover"
          >
            {showPassword ? <EyeOff /> : <Eye />}
          </button>
        </div>

        {errors.password && (
          <p id="password-error" role="alert" className="mt-1 text-sm text-red-500">
            {errors.password}
          </p>
        )}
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

      {errors.form && (
        <p role="alert" className="text-sm text-red-500">{errors.form}</p>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className="w-full bg-secondary hover:bg-secondary-hover text-white font-semibold py-3.5 rounded-lg shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer"
      >
        {isLoading ? "Logging in..." : "Login →"}
      </button>
    </form>
  );
}
