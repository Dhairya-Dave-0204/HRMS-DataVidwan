import { Download, FileText, Mail, MailOpen } from "lucide-react";
import { downloadAnnouncement } from "@/employee/announcements/utils/announcements";

export default function AnnouncementReader({ announcement, isRead, onToggle }) {
  const download = () => downloadAnnouncement(announcement);

  return (
    <section className="p-6 border shadow-sm lg:col-span-7 rounded-2xl bg-card border-border flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 mb-5 border-b border-border">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-accent-background text-secondary">
                {announcement.category}
              </span>
              <span
                className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                  isRead
                    ? "bg-success/15 text-success"
                    : "bg-warning/15 text-warning"
                }`}
              >
                {isRead ? "Read" : "Unread"}
              </span>
            </div>

            <h2 className="text-xl font-bold text-text-primary">
              {announcement.title}
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              Published by {announcement.department} on{" "}
              {announcement.date}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggle}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
            >
              {isRead ? <Mail size={14} /> : <MailOpen size={14} />}
              <span>
                {isRead ? "Mark as Unread" : "Mark as Read"}
              </span>
            </button>

            <button
              type="button"
              onClick={download}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
            >
              <Download size={14} />
              <span>Download Notice</span>
            </button>
          </div>
        </div>

        <div className="p-5 border rounded-xl bg-background border-border">
          <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-text-primary">
            {announcement.content}
          </pre>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-4 mt-6 border rounded-xl bg-background border-border">
        <div className="flex items-center gap-2.5 text-xs text-text-secondary">
          <FileText size={16} className="text-secondary shrink-0" />
          <span className="font-medium text-text-primary">
            {announcement.attachmentName}
          </span>
        </div>

        <button
          type="button"
          onClick={download}
          className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer text-secondary hover:text-secondary-hover"
        >
          <Download size={14} />
          <span>Download Attachment</span>
        </button>
      </div>
    </section>
  );
}
