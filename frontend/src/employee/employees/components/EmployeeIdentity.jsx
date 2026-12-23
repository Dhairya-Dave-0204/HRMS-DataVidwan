const labels = new Map([
  ["EMPLOYEE", "Employee"],
  ["HR_ADMIN", "HR Admin"],
  ["SUPER_ADMIN", "Super Admin"],
]);

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

export default function EmployeeIdentity({ employee }) {
  const parts = [text(employee.firstName), text(employee.lastName)].filter(
    Boolean,
  );
  const name = text(employee.name) || parts.join(" ") || "Not provided";
  const initials = parts
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  const roles = Array.isArray(employee.roles)
    ? employee.roles.map(text).filter(Boolean)
    : [];

  return (
    <span className="flex flex-col items-center text-center wrap-anywhere">
      <span
        aria-hidden="true"
        className="flex items-center justify-center w-20 h-20 text-2xl font-bold border-2 rounded-full bg-accent-background border-secondary/40 text-secondary"
      >
        {initials || "?"}
      </span>
      <span className="mt-4 text-lg font-bold text-text-primary">{name}</span>
      <span className="mt-1 text-sm text-text-secondary">
        {text(employee.designation) || "Not provided"}
      </span>
      <span className="flex flex-wrap justify-center gap-1.5 mt-3">
        {roles.map((role) => (
          <span
            key={role}
            className="px-3 py-1 text-xs font-semibold rounded-full bg-primary/10 text-primary"
          >
            {labels.get(role) ?? role}
          </span>
        ))}
      </span>
    </span>
  );
}
