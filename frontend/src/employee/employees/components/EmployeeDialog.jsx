import { useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import EmployeeIdentity from "@/employee/employees/components/EmployeeIdentity";

export default function EmployeeDialog({
  employee,
  details,
  error,
  onRetry,
  onClose,
}) {
  const dialog = useRef(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label="Employee details"
      aria-describedby={details ? "employee-bio" : undefined}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="w-full max-w-md p-0 m-auto border shadow-2xl rounded-2xl bg-card border-border backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="relative p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          className="absolute p-2 transition rounded-lg cursor-pointer top-3 right-3 text-text-secondary hover:bg-background hover:text-primary"
        >
          <X size={20} />
        </button>
        <EmployeeIdentity employee={details ?? employee} />
        {error ? (
          <div
            role="alert"
            className="mt-5 text-sm text-center text-text-secondary"
          >
            <p>{error.message}</p>
            {error.retry && (
              <button
                type="button"
                className="mt-2 font-semibold text-primary"
                onClick={onRetry}
              >
                Retry
              </button>
            )}
          </div>
        ) : details ? (
          <>
            <p className="mt-3 text-sm text-center text-text-secondary wrap-anywhere">
              {details.email || "Not provided"}
            </p>
            <div className="pt-5 mt-6 border-t border-border">
              <h2 className="font-bold text-text-primary">Bio</h2>
              <p
                id="employee-bio"
                className="mt-2 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere text-text-secondary"
              >
                {details.bio || "Not provided"}
              </p>
            </div>
          </>
        ) : (
          <p
            role="status"
            className="mt-5 text-sm text-center text-text-secondary"
          >
            Loading email and bio...
          </p>
        )}
      </div>
    </dialog>
  );
}
