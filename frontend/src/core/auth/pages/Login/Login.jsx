import LoginForm from "@/core/auth/components/LoginForm/LoginForm";

export default function Login() {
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

        <LoginForm />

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
