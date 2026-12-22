import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import EmployeeIdentity from "@/employee/employees/components/EmployeeIdentity";

export default function EmployeeDialog({ employee, onClose }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={employee.name}
      aria-describedby="employee-bio"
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
        <EmployeeIdentity employee={employee} />
        <p className="mt-3 text-center text-sm text-text-secondary [overflow-wrap:anywhere]">
          {employee.email}
        </p>
        <div className="pt-5 mt-6 border-t border-border">
          <h2 className="font-bold text-text-primary">Bio</h2>
          <p id="employee-bio" className="mt-2 text-sm leading-relaxed text-text-secondary">
            {employee.bio}
          </p>
        </div>
      </div>
    </dialog>
  );
}
