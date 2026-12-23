export default function EmployeePagination({ pagination, count, onPage }) {
  const { page, limit, totalPages, totalEmployees } = pagination;
  if (!count || !totalPages) return null;

  const offset = (page - 1) * limit;
  const buttonClass =
    "px-3 py-2 font-semibold border rounded-xl bg-surface border-border text-primary enabled:hover:border-secondary disabled:opacity-40";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-secondary">
      <p role="status">
        Showing {offset + 1}&ndash;{offset + count} of {totalEmployees}{" "}
        {totalEmployees === 1 ? "employee" : "employees"}
      </p>
      {totalPages > 1 && (
        <nav
          aria-label="Directory pages"
          className="flex flex-wrap items-center gap-3"
        >
          <button
            type="button"
            className={buttonClass}
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className={buttonClass}
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
