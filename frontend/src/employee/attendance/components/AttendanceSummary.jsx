import { duration } from "@/employee/attendance/utils/calendar";
import { CalendarCheck, CalendarOff, PartyPopper, Clock } from "lucide-react";

export default function AttendanceSummary({ stats }) {
  const cards = [
    [
      "Present Days",
      stats?.presentDays,
      CalendarCheck,
      "bg-success/15 text-success",
    ],
    ["Absent Days", stats?.absentDays, CalendarOff, "bg-error/15 text-error"],
    [
      "Holidays in Month",
      stats?.holidays,
      PartyPopper,
      "bg-accent-background text-secondary",
    ],
    [
      "Finalized Hours",
      duration(stats?.totalWorkingDurationSeconds),
      Clock,
      "bg-primary/10 text-primary",
    ],
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map(([title, value, Icon, color]) => (
        <div
          key={title}
          className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border"
        >
          <div>
            <p className="text-xs font-semibold tracking-wide uppercase text-text-secondary">
              {title}
            </p>
            <p
              className={
                "mt-1 text-2xl font-bold " +
                (Icon === Clock ? "text-secondary" : "text-text-primary")
              }
            >
              {value ?? "\u2014"}
            </p>
          </div>
          <div
            className={
              "flex items-center justify-center w-11 h-11 rounded-xl " + color
            }
          >
            <Icon size={21} />
          </div>
        </div>
      ))}
      <dl className="grid grid-cols-2 gap-3 p-4 text-sm border shadow-sm col-span-full sm:grid-cols-3 lg:grid-cols-5 rounded-2xl bg-card border-border">
        {[
          ["On Leave Dates", stats?.onLeaveDays],
          ["Approved Leave Days", stats?.approvedLeaveDays],
          ["Paid Leave Days", stats?.paidLeaveDays],
          ["Unpaid Leave Days", stats?.unpaidLeaveDays],
          ["Uncovered Absence Days", stats?.uncoveredAbsenceDays],
        ].map(([title, value]) => (
          <div key={title}>
            <dt className="text-xs font-semibold text-text-secondary">
              {title}
            </dt>
            <dd className="text-lg font-bold text-primary">
              {value ?? "Unavailable"}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
