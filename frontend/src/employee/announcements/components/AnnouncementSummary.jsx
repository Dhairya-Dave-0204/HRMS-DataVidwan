import { Mail, MailOpen, Megaphone } from "lucide-react";

export default function AnnouncementSummary({ total, unread }) {
  const counts = [
    {
      label: "Total Announcements",
      value: total,
      icon: Megaphone,
      color: "bg-accent-background text-secondary",
    },
    {
      label: "Unread",
      value: unread,
      icon: Mail,
      color: "bg-warning/15 text-warning",
    },
    {
      label: "Read",
      value: total - unread,
      icon: MailOpen,
      color: "bg-success/15 text-success",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {counts.map(({ label, value, icon: Icon, color }) => (
        <div
          key={label}
          className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border"
        >
          <div>
            <p className="text-xs font-semibold tracking-wide uppercase text-text-secondary">
              {label}
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">{value}</p>
          </div>
          <div
            className={`flex items-center justify-center w-11 h-11 rounded-xl ${color}`}
          >
            <Icon size={21} />
          </div>
        </div>
      ))}
    </div>
  );
}
