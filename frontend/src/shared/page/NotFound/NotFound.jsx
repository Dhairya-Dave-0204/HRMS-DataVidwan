import { Link } from "react-router-dom";

function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-background">
      <h1 className="text-6xl font-bold text-primary">404</h1>

      <p className="mt-3 text-lg font-semibold text-text-primary">
        Page not found
      </p>

      <p className="mt-2 text-sm text-text-secondary">
        The page you're looking for doesn't exist.
      </p>

      <Link
        to="/"
        className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white hover:bg-primary-hover"
      >
        Back to Login
      </Link>
    </div>
  );
}

export default NotFound;
