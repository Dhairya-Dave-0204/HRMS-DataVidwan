import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { employees } from "@/employee/employees/data/employees";
import {
  EmployeeDialog,
  EmployeeIdentity,
} from "@/employee/employees/components/employeeComponent.index";

export default function Employees() {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const query = search.trim().toLowerCase();
  const matches = employees.filter(({ name, role, designation }) =>
    [name, role, designation].some((field) => field.toLowerCase().includes(query)),
  );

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
          aria-label="Search employees"
          placeholder="Search by name, role or designation"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full py-3 pl-11 pr-4 text-sm border shadow-sm rounded-xl outline-none bg-surface border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {matches.map((employee) => (
          <button
            key={employee.id}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setSelected(employee)}
            className="p-6 transition border shadow-sm cursor-pointer rounded-2xl bg-card border-border hover:border-secondary hover:shadow-md focus-visible:outline-2 focus-visible:outline-secondary"
          >
            <EmployeeIdentity employee={employee} />
          </button>
        ))}
      </div>

      {!matches.length && (
        <p role="status" className="py-8 text-center text-text-secondary">
          No employees match your search.
        </p>
      )}

      {selected && (
        <EmployeeDialog employee={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
