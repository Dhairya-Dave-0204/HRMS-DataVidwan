import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export default function Login() {
  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear the error when the user starts correcting the field
    setErrors((prev) => ({
      ...prev,
      [name]: "",
    }));
  };

  // Validate form fields
  const validateForm = () => {
    const newErrors = {};

    if (!form.email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      newErrors.email = "Please enter a valid email address.";
    }

    if (!form.password) {
      newErrors.password = "Password is required.";
    }

    if (form.password.length < 8 || form.password.length > 16) {
      newErrors.password = "Password must be 8 to 16 characters.";
    }

    return newErrors;
  };

  // Handle form submission
  const handleSubmit = (e) => {
    e.preventDefault();

    const validationErrors = validateForm();

    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    // Form is valid. Backend authentication will be integrated later.
    console.log("Form validation successful.");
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
              value={form.email}
              onChange={handleChange}
              className="w-full px-4 py-3 transition-all border rounded-lg outline-none bg-surface border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
            />

            {errors.email && (
              <p className="mt-1 text-sm text-red-500">{errors.email}</p>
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
                type={showPassword ? "text" : "password" }
                name="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                value={form.password}
                onChange={handleChange}
                required
                className="w-full px-4 py-3 pr-20 transition-all border rounded-lg outline-none bg-surface border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute text-sm font-semibold -translate-y-1/2 right-3 top-1/2 text-secondary hover:text-secondary-hover"
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>

            {errors.password && (
              <p className="mt-1 text-sm text-red-500">{errors.password}</p>
            )}
          </div>

          {/* Forgot Password */}
          <div className="flex justify-end">
            <a
              href="#forgot-password"
              className="text-sm font-semibold transition text-secondary hover:text-secondary-hover"
            >
              Forgot Password?
            </a>
          </div>

          {/* Login Button */}
          <button
            type="submit"
            className="w-full bg-secondary hover:bg-secondary-hover text-white font-semibold py-3.5 rounded-lg shadow-md hover:shadow-lg transition-all duration-200 cursor-pointer"
          >
            Login →
          </button>
        </form>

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
