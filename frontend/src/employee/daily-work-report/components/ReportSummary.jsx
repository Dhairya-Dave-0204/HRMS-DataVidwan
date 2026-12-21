import { ClipboardCheck, FileText, Paperclip } from "lucide-react";
import { summarizeReports } from "@/employee/daily-work-report/utils/reports";
import { getOffsetIsoDate } from "@/utils/date.utils";

export default function ReportSummary({ reports }) {
  const { submittedToday } = summarizeReports(reports, getOffsetIsoDate());
  const cards = [
    {
      label: "Today's Status",
      value: submittedToday ? "Submitted" : "Pending",
      icon: ClipboardCheck,
      color: submittedToday ? "bg-success/15 text-success" : "bg-warning/15 text-warning",
    },
    {
      label: "Total Reports Logged",
      value: reports.length,
      icon: FileText,
      color: "bg-accent-background text-secondary",
    },
    {
      label: "Data Files Attached",
      value: reports.filter((report) => report.file).length,
      icon: Paperclip,
      color: "bg-info/15 text-info",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {cards.map(({ label, value, icon: Icon, color }) => (
        <div key={label} className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">{label}</p>
            <p className="mt-1 text-2xl font-bold text-text-primary">{value}</p>
          </div>
          <div className={"flex items-center justify-center w-11 h-11 rounded-xl " + color}>
            <Icon size={21} />
          </div>
        </div>
      ))}
    </div>
  );
}
