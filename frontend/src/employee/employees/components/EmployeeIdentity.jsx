export default function EmployeeIdentity({ employee }) {
  const { name, role, designation } = employee;
  const parts = name.trim().split(/\s+/);
  const initials = [parts[0], parts.length > 1 ? parts.at(-1) : ""]
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();

  return (
    <span className="flex flex-col items-center text-center">
      <span
        aria-hidden="true"
        className="flex items-center justify-center w-20 h-20 text-2xl font-bold border-2 rounded-full bg-accent-background border-secondary/40 text-secondary"
      >
        {initials}
      </span>
      <span className="mt-4 text-lg font-bold text-text-primary">{name}</span>
      <span className="mt-1 text-sm text-text-secondary">{designation}</span>
      <span className="px-3 py-1 mt-3 text-xs font-semibold rounded-full bg-primary/10 text-primary">
        {role}
      </span>
    </span>
  );
}
