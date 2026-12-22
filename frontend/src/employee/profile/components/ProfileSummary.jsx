const roleLabels = {
  EMPLOYEE: "Employee",
  HR_ADMIN: "HR Admin",
  SUPER_ADMIN: "Super Admin",
};

export default function ProfileSummary({ profile }) {
  const { firstName, lastName, email, roles } = profile;
  const name = [firstName, lastName].join(" ");
  const initials = [firstName, lastName]
    .map((part) => Array.from(part.trim())[0])
    .join("")
    .toUpperCase();
  return (
    <div className="flex items-center gap-4 pb-6 mb-6 border-b border-border">
      <span
        aria-hidden="true"
        className="flex items-center justify-center w-20 h-20 text-2xl font-bold border-2 rounded-full border-secondary/40 bg-accent-background text-secondary shrink-0"
      >
        {initials}
      </span>
      <div className="min-w-0 wrap-break-word">
        <h2 className="text-lg font-bold text-text-primary">{name}</h2>
        <p className="text-sm text-text-secondary">{email}</p>
        <div className="flex flex-wrap gap-2 mt-1.5">
          {roles.map((role) => (
            <span
              key={role}
              className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-accent-background text-secondary"
            >
              {roleLabels[role] ?? role}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
