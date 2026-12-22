import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";

import { useAuth } from "@/core/auth/useAuth";
import { hasPermission, PERMISSIONS } from "@/core/authorization/permissions";

import {
  getEmployees,
  getEmployeeById,
} from "@/employee/employees/services/employeeService";

import {
  EmployeeDialog,
  EmployeeIdentity,
  EmployeePagination,
} from "@/employee/employees/components/employeeComponent.index";

export default function Employees() {
  const { user } = useAuth();
  if (!hasPermission(user, PERMISSIONS.DIRECTORY_READ_ALL)) return null;
  return <Directory key={user.id} />;
}

function requestError(error, details = false) {
  const status = error.response?.status;
  if (status === 403) {
    return {
      message: "You do not have permission to view this information.",
      retry: false,
    };
  }
  if (details && status === 404) {
    return { message: "This employee is no longer available.", retry: false };
  }
  return {
    message: details
      ? "Could not load employee details."
      : "Could not load the employee directory.",
    retry: true,
  };
}

function Directory() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({ search: "", page: 1 });
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [detailResult, setDetailResult] = useState(null);
  const term = search.trim();

  useEffect(() => {
    if (term === query.search) return;
    const timer = setTimeout(
      () => setQuery({ search: term, page: 1 }),
      term ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [term, query.search]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getEmployees(query, { signal })
      .then(({ employees, pagination }) => {
        if (signal.aborted) return;
        if (!Array.isArray(employees) || !pagination)
          throw new Error("Invalid directory");
        const lastPage = Math.max(1, pagination.totalPages);
        if (query.page > lastPage) {
          setQuery((current) =>
            current === query ? { ...query, page: lastPage } : current,
          );
          return;
        }
        setResult({ query, employees, pagination });
      })
      .catch((error) => {
        if (!signal.aborted) setResult({ query, error: requestError(error) });
      });
    return () => controller.abort();
  }, [query]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    const { signal } = controller;
    getEmployeeById(selected.id, { signal })
      .then((employee) => {
        if (signal.aborted) return;
        if (employee?.id !== selected.id) throw new Error("Invalid employee");
        setDetailResult({ selected, employee });
      })
      .catch((error) => {
        if (!signal.aborted)
          setDetailResult({ selected, error: requestError(error, true) });
      });
    return () => controller.abort();
  }, [selected]);

  // Bind each response to the exact request, including retries of the same ID.
  const list = term === query.search && result?.query === query ? result : null;
  const detail =
    selected && detailResult?.selected === selected ? detailResult : null;

  return (
    <div className="mx-auto space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Employee Directory
          </h1>
          <p className="text-sm text-text-secondary">
            Get to know the people at DataVidwan.
          </p>
        </div>

        <Link
          to="/employee/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border cursor-pointer rounded-xl bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <div className="relative max-w-lg">
        <Search
          size={18}
          className="absolute -translate-y-1/2 left-4 top-1/2 text-text-muted"
        />
        <input
          type="search"
          aria-label="Search employees by name"
          placeholder="Search by name"
          maxLength={100}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full py-3 pr-4 text-sm border shadow-sm outline-none pl-11 rounded-xl bg-surface border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />
      </div>

      {!list ? (
        <p role="status" className="py-8 text-center text-text-secondary">
          Loading employees...
        </p>
      ) : list.error ? (
        <div role="alert" className="py-8 text-center text-text-secondary">
          <p>{list.error.message}</p>
          {list.error.retry && (
            <button
              type="button"
              className="mt-3 font-semibold text-primary"
              onClick={() => setQuery({ ...query })}
            >
              Retry
            </button>
          )}
        </div>
      ) : !list.employees.length ? (
        <div role="status" className="py-8 text-center text-text-secondary">
          {query.search ? (
            <>
              <p>No employees found matching your search.</p>
              <button
                type="button"
                className="mt-3 font-semibold text-primary"
                onClick={() => setSearch("")}
              >
                Clear search
              </button>
            </>
          ) : (
            "No employees available."
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.employees.map((employee) => (
              <button
                key={employee.id}
                type="button"
                aria-haspopup="dialog"
                onClick={() => setSelected({ ...employee })}
                className="min-w-0 p-6 transition border shadow-sm cursor-pointer rounded-2xl bg-card border-border hover:border-secondary hover:shadow-md focus-visible:outline-2 focus-visible:outline-secondary"
              >
                <EmployeeIdentity employee={employee} />
              </button>
            ))}
          </div>

          <EmployeePagination
            pagination={list.pagination}
            count={list.employees.length}
            onPage={(page) => setQuery({ ...query, page })}
          />
        </>
      )}

      {selected && (
        <EmployeeDialog
          employee={selected}
          details={detail?.employee}
          error={detail?.error}
          onRetry={() => setSelected({ ...selected })}
          onClose={() => {
            setSelected(null);
            setDetailResult(null);
          }}
        />
      )}
    </div>
  );
}
