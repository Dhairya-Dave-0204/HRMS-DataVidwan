import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Bell,
  Briefcase,
  CheckCircle2,
  Clock,
  Phone,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";

const EMPLOYEE_NOTIFICATIONS_KEY = "hrms_demo_employee_notifications";

const BASE_EMPLOYEES = [
  {
    employeeId: "DV-EMP-001",
    name: "Demo Employee",
    email: "demo@datavidwan.com",
    role: "Employee",
    mobile: "+91 98765 43210",
    ongoingWork: "HRMS Dashboard & Profile Module",
    attendanceStatus: "Present",
    reportingStatus: "Submitted",
    clockIn: "09:12 AM",
    clockOut: "Active",
  },
  {
    employeeId: "DV-EMP-002",
    name: "Aarav Sharma",
    email: "aarav.sharma@datavidwan.com",
    role: "Frontend Developer",
    mobile: "+91 98230 11223",
    ongoingWork: "Attendance Calendar & Leave UI",
    attendanceStatus: "Present",
    reportingStatus: "Submitted",
    clockIn: "09:04 AM",
    clockOut: "06:10 PM",
  },
  {
    employeeId: "DV-EMP-003",
    name: "Priya Patel",
    email: "priya.patel@datavidwan.com",
    role: "Backend Engineer",
    mobile: "+91 98980 44556",
    ongoingWork: "Auth API & Role Middleware",
    attendanceStatus: "Present",
    reportingStatus: "Submitted",
    clockIn: "09:18 AM",
    clockOut: "Active",
  },
  {
    employeeId: "DV-EMP-004",
    name: "Rohan Verma",
    email: "rohan.verma@datavidwan.com",
    role: "UI/UX Designer",
    mobile: "+91 97123 77889",
    ongoingWork: "Design System & Dark Theme Tokens",
    attendanceStatus: "Work From Home",
    reportingStatus: "Submitted",
    clockIn: "09:30 AM",
    clockOut: "06:25 PM",
  },
  {
    employeeId: "DV-EMP-005",
    name: "Sneha Nair",
    email: "sneha.nair@datavidwan.com",
    role: "HR Executive",
    mobile: "+91 96543 21098",
    ongoingWork: "Q4 Onboarding & Leave Policy Review",
    attendanceStatus: "Late",
    reportingStatus: "Pending",
    clockIn: "10:15 AM",
    clockOut: "Active",
  },
  {
    employeeId: "DV-EMP-006",
    name: "Karan Mehta",
    email: "karan.mehta@datavidwan.com",
    role: "QA Engineer",
    mobile: "+91 95111 33445",
    ongoingWork: "Regression Suite for Employee Portal",
    attendanceStatus: "Present",
    reportingStatus: "Submitted",
    clockIn: "09:00 AM",
    clockOut: "06:00 PM",
  },
  {
    employeeId: "DV-EMP-007",
    name: "Neha Kulkarni",
    email: "neha.kulkarni@datavidwan.com",
    role: "Project Manager",
    mobile: "+91 94220 66778",
    ongoingWork: "Sprint 12 Release Coordination",
    attendanceStatus: "On Leave",
    reportingStatus: "Approved Leave",
    clockIn: "—",
    clockOut: "—",
  },
];

const STATUS_BADGE_STYLES = {
  Present: "bg-success/15 text-success",
  "Work From Home": "bg-info/15 text-info",
  Late: "bg-warning/15 text-warning",
  "On Leave": "bg-error/15 text-error",
};

const FILTER_OPTIONS = ["All", "Present", "Work From Home", "Late", "On Leave"];

function loadSyncedDemoEmployee(baseRecord) {
  let next = { ...baseRecord };

  try {
    const profileRaw = localStorage.getItem("hrms_demo_profile_details");
    if (profileRaw) {
      const parsed = JSON.parse(profileRaw);
      if (parsed?.name) next.name = parsed.name;
      if (parsed?.mobile) next.mobile = parsed.mobile;
    }
  } catch {
    // Keep default demo profile fields
  }

  try {
    const workRaw = localStorage.getItem("hrms_demo_work_log");
    if (workRaw) {
      const workLog = JSON.parse(workRaw);
      if (workLog?.checkInTime) {
        next.clockIn = workLog.checkInTime;
        next.clockOut = workLog.isClockedIn
          ? "Active"
          : workLog.checkOutTime || "—";
      }
    }
  } catch {
    // Keep default demo work log fields
  }

  return next;
}

function readEmployeeNotifications() {
  try {
    const raw = localStorage.getItem(EMPLOYEE_NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function Employees() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [notifications, setNotifications] = useState(() =>
    readEmployeeNotifications(),
  );
  const [notifyTarget, setNotifyTarget] = useState(null);
  const [notifyForm, setNotifyForm] = useState({
    priority: "General",
    title: "",
    message: "",
  });

  const openNotifyModal = (employee) => {
    setNotifyTarget(employee);
    setNotifyForm({
      priority: "General",
      title: "",
      message: "",
    });
  };

  const handleSendNotification = (e) => {
    e.preventDefault();
    if (!notifyTarget) return;

    const trimmedTitle = notifyForm.title.trim();
    const trimmedMessage = notifyForm.message.trim();

    if (trimmedTitle.length < 2 || trimmedMessage.length < 3) {
      toast.error("Please enter both notification subject and message.");
      return;
    }

    const newNotification = {
      id: `emp-notif-${Date.now()}`,
      recipientId: notifyTarget.employeeId,
      recipientName: notifyTarget.name,
      recipientRole: notifyTarget.role,
      priority: notifyForm.priority,
      title: trimmedTitle,
      message: trimmedMessage,
      sentAt: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      read: false,
    };

    const next = [newNotification, ...notifications];
    setNotifications(next);
    localStorage.setItem(EMPLOYEE_NOTIFICATIONS_KEY, JSON.stringify(next));
    toast.success(`Notification sent to ${notifyTarget.name}`);
    setNotifyTarget(null);
  };

  const handleDeleteNotification = (id) => {
    const next = notifications.filter((item) => item.id !== id);
    setNotifications(next);
    localStorage.setItem(EMPLOYEE_NOTIFICATIONS_KEY, JSON.stringify(next));
    toast.success("Notification removed.");
  };

  const employees = useMemo(
    () =>
      BASE_EMPLOYEES.map((emp, index) =>
        index === 0 ? loadSyncedDemoEmployee(emp) : emp,
      ),
    [],
  );

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return employees.filter((emp) => {
      const matchesStatus =
        statusFilter === "All" || emp.attendanceStatus === statusFilter;

      if (!matchesStatus) return false;
      if (!q) return true;

      return (
        emp.employeeId.toLowerCase().includes(q) ||
        emp.name.toLowerCase().includes(q) ||
        emp.role.toLowerCase().includes(q) ||
        emp.mobile.toLowerCase().includes(q) ||
        emp.ongoingWork.toLowerCase().includes(q)
      );
    });
  }, [employees, searchQuery, statusFilter]);

  const presentCount = employees.filter(
    (emp) => emp.attendanceStatus !== "On Leave",
  ).length;
  const activeClockedInCount = employees.filter(
    (emp) => emp.clockOut === "Active",
  ).length;
  const reportedCount = employees.filter(
    (emp) => emp.reportingStatus === "Submitted",
  ).length;

  const summaryCards = [
    {
      label: "Total Employees",
      value: employees.length,
      icon: Users,
      accent: "bg-primary/10 text-primary",
    },
    {
      label: "Working Today",
      value: presentCount,
      icon: UserCheck,
      accent: "bg-success/15 text-success",
    },
    {
      label: "Currently Clocked In",
      value: activeClockedInCount,
      icon: Clock,
      accent: "bg-accent-background text-secondary",
    },
    {
      label: "Reports Submitted",
      value: reportedCount,
      icon: Briefcase,
      accent: "bg-info/15 text-info",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Employees Directory
          </h1>
          <p className="text-sm text-text-secondary">
            Total {employees.length} employees — view roles, ongoing work,
            attendance reporting, and clock in/out times.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/employee/dashboard")}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
        >
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </button>
      </div>

      {/* Count & Status Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                  {card.label}
                </p>
                <p className="mt-1 text-2xl font-bold text-text-primary">
                  {card.value}
                </p>
              </div>
              <div
                className={`flex items-center justify-center w-11 h-11 rounded-xl ${card.accent}`}
              >
                <Icon size={21} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Search & Attendance Filter */}
      <section className="p-5 border shadow-sm rounded-2xl bg-card border-border space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search
              size={16}
              className="absolute -translate-y-1/2 left-3.5 top-1/2 text-text-muted"
            />
            <input
              type="text"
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
              <tr className="border-b bg-background border-border text-xs font-semibold uppercase tracking-wider text-text-secondary">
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
                      <div className="text-xs space-y-1">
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
                        onClick={() => openNotifyModal(emp)}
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

      {/* Sent Individual Employee Notifications */}
      <section className="p-6 border shadow-sm rounded-2xl bg-card border-border space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
          <div>
            <h2 className="text-lg font-bold text-text-primary">
              Sent Employee Notifications
            </h2>
            <p className="text-xs text-text-secondary">
              Individual notifications sent directly from the employee
              directory.
            </p>
          </div>
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
            {notifications.length} Sent
          </span>
        </div>

        {notifications.length === 0 ? (
          <p className="py-6 text-sm text-center text-text-secondary">
            No individual notifications sent yet. Click <strong>Notify</strong>{" "}
            next to any employee above to send one.
          </p>
        ) : (
          <div className="space-y-3">
            {notifications.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 p-4 border rounded-xl bg-background border-border"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-text-primary">
                      {item.title}
                    </span>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-accent-background text-secondary">
                      To: {item.recipientName} ({item.recipientId})
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                        item.priority === "Urgent"
                          ? "bg-error/15 text-error"
                          : item.priority === "Reminder"
                            ? "bg-warning/15 text-warning"
                            : "bg-info/15 text-info"
                      }`}
                    >
                      {item.priority}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary">{item.message}</p>
                  <p className="text-[11px] text-text-muted">
                    Sent at {item.sentAt} • {item.read ? "Read" : "Unread"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteNotification(item.id)}
                  aria-label={`Delete notification ${item.title}`}
                  className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-error hover:bg-error/10"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Send Notification Modal */}
      {notifyTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="send-notification-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-md p-6 border shadow-2xl rounded-2xl bg-card border-border space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
              <div>
                <h3
                  id="send-notification-title"
                  className="text-base font-bold text-text-primary"
                >
                  Send Notification
                </h3>
                <p className="text-xs text-text-secondary">
                  To: <strong>{notifyTarget.name}</strong> (
                  {notifyTarget.employeeId} • {notifyTarget.role})
                </p>
              </div>

              <button
                type="button"
                onClick={() => setNotifyTarget(null)}
                aria-label="Close modal"
                className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-text-primary hover:bg-background"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSendNotification} className="space-y-4">
              <div>
                <label className="block mb-1.5 text-xs font-semibold text-text-primary">
                  Priority
                </label>
                <select
                  value={notifyForm.priority}
                  onChange={(e) =>
                    setNotifyForm((prev) => ({
                      ...prev,
                      priority: e.target.value,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                >
                  <option value="General">General</option>
                  <option value="Reminder">Reminder</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block mb-1.5 text-xs font-semibold text-text-primary">
                  Subject / Title
                </label>
                <input
                  type="text"
                  value={notifyForm.title}
                  onChange={(e) =>
                    setNotifyForm((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  required
                  placeholder="e.g. Please submit sprint update"
                  className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                />
              </div>

              <div>
                <label className="block mb-1.5 text-xs font-semibold text-text-primary">
                  Message
                </label>
                <textarea
                  rows={4}
                  value={notifyForm.message}
                  onChange={(e) =>
                    setNotifyForm((prev) => ({
                      ...prev,
                      message: e.target.value,
                    }))
                  }
                  required
                  placeholder={`Write a direct message for ${notifyTarget.name}...`}
                  className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none resize-y bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setNotifyTarget(null)}
                  className="px-4 py-2 text-sm font-semibold transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-secondary hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
                >
                  <Send size={15} />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
