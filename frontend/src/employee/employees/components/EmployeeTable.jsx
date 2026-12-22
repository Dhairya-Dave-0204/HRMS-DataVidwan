import { useState } from "react";
import { Bell, CheckCircle2, Phone, Search } from "lucide-react";

const STATUS_BADGE_STYLES = {
  Present: "bg-success/15 text-success",
  "Work From Home": "bg-info/15 text-info",
  Late: "bg-warning/15 text-warning",
  "On Leave": "bg-error/15 text-error",
};
const FILTER_OPTIONS = ["All", ...Object.keys(STATUS_BADGE_STYLES)];

export default function EmployeeTable({ employees, onNotify }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const query = searchQuery.trim().toLowerCase();
  const filteredEmployees = employees.filter((employee) => {
    if (statusFilter !== "All" && employee.attendanceStatus !== statusFilter)
      return false;
    const { employeeId, name, email, role, mobile, ongoingWork } = employee;
    return [employeeId, name, email, role, mobile, ongoingWork].some((field) =>
      field.toLowerCase().includes(query),
    );
  });

  return (
    <section className="p-5 space-y-4 border shadow-sm rounded-2xl bg-card border-border">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search
            size={16}
            className="absolute -translate-y-1/2 left-3.5 top-1/2 text-text-muted"
          />
          <input
            type="search"
            aria-label="Search employees"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, name, role, mobile, or work..."
            className="w-full py-2.5 pl-10 pr-4 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option}
              aria-pressed={statusFilter === option}
              type="button"
              onClick={() => setStatusFilter(option)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-all duration-200 cursor-pointer ${
                statusFilter === option
                  ? "bg-secondary text-white border-secondary shadow-sm"
                  : "bg-background text-text-secondary border-border hover:border-secondary/60"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {/* Employees Table */}
      <div className="overflow-x-auto border rounded-xl border-border">
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold tracking-wider uppercase border-b bg-background border-border text-text-secondary">
              <th className="px-4 py-3.5">Employee ID</th>
              <th className="px-4 py-3.5">Employee</th>
              <th className="px-4 py-3.5">Role</th>
              <th className="px-4 py-3.5">Mobile Number</th>
              <th className="px-4 py-3.5">Ongoing Work</th>
              <th className="px-4 py-3.5">Attendance Reporting</th>
              <th className="px-4 py-3.5">Clock In / Out</th>
              <th className="px-4 py-3.5 text-right">Notify</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filteredEmployees.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-10 text-center text-text-secondary"
                >
                  No employees match your current search or filter.
                </td>
              </tr>
            ) : (
              filteredEmployees.map((emp) => (
                <tr
                  key={emp.employeeId}
                  className="transition-colors hover:bg-background/70"
                >
                  <td className="px-4 py-3.5 font-semibold whitespace-nowrap text-text-primary">
                    {emp.employeeId}
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <p className="font-semibold text-text-primary">
                      {emp.name}
                    </p>
                    <p className="text-xs text-text-muted">{emp.email}</p>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="inline-flex px-2.5 py-1 text-xs font-semibold rounded-lg bg-accent-background text-secondary">
                      {emp.role}
                    </span>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap text-text-secondary">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone size={13} className="text-text-muted" />
                      {emp.mobile}
                    </span>
                  </td>

                  <td className="px-4 py-3.5 min-w-[210px] text-text-primary">
                    {emp.ongoingWork}
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                          STATUS_BADGE_STYLES[emp.attendanceStatus] ||
                          "bg-background text-text-secondary"
                        }`}
                      >
                        {emp.attendanceStatus}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                        <CheckCircle2 size={12} className="text-secondary" />
                        Report: {emp.reportingStatus}
                      </span>
                    </div>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="space-y-1 text-xs">
                      <p className="font-medium text-text-primary">
                        In:{" "}
                        <span className="text-text-secondary">
                          {emp.clockIn}
                        </span>
                      </p>
                      <p className="font-medium text-text-primary">
                        Out:{" "}
                        <span
                          className={
                            emp.clockOut === "Active"
                              ? "font-semibold text-secondary"
                              : "text-text-secondary"
                          }
                        >
                          {emp.clockOut}
                        </span>
                      </p>
                    </div>
                  </td>

                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onNotify(emp)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white transition-all duration-200 rounded-lg shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
                      title={`Send notification to ${emp.name}`}
                    >
                      <Bell size={13} />
                      <span>Notify</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-text-muted">
        Showing {filteredEmployees.length} of {employees.length} employees.
      </p>
    </section>
  );
}
