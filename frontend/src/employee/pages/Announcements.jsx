import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  CheckCheck,
  Download,
  FileText,
  Mail,
  MailOpen,
  Megaphone,
  Search,
} from "lucide-react";

const READ_STORAGE_KEY = "hrms_demo_read_announcements";

const ANNOUNCEMENTS = [
  {
    id: "ann-001",
    title: "Q4 Performance Reviews Open",
    department: "HR Team",
    date: "Dec 18, 2026",
    category: "HR Notice",
    attachmentName: "Q4_Performance_Review_Guide_2026.txt",
    summary:
      "Self-assessments for Q4 2026 are now open in the portal. Complete yours before Dec 28.",
    content: [
      "Dear Team,",
      "",
      "The Q4 2026 performance review cycle is officially open. All employees are requested to submit their self-evaluation and goal reflections by December 28, 2026.",
      "",
      "Key Dates:",
      "- Self-Assessment Window: Dec 18 - Dec 28, 2026",
      "- Manager Reviews: Dec 29, 2026 - Jan 06, 2027",
      "- 1-on-1 Feedback Meetings: Jan 08 - Jan 15, 2027",
      "",
      "Please reach out to HR if you need any assistance accessing your review goals.",
      "",
      "Regards,",
      "DataVidwan HR Team",
    ].join("\n"),
  },
  {
    id: "ann-002",
    title: "Updated Hybrid Work Guidelines",
    department: "Operations",
    date: "Dec 14, 2026",
    category: "Policy",
    attachmentName: "Hybrid_Work_Policy_2026.txt",
    summary:
      "Revised core collaboration hours and WFH request guidelines effective January 2027.",
    content: [
      "Hello Everyone,",
      "",
      "Following feedback from engineering and operations teams, we have refreshed our Hybrid Work Guidelines effective January 1, 2027.",
      "",
      "Highlights:",
      "- Core collaboration hours remain 11:00 AM to 4:00 PM IST.",
      "- Please mark Work From Home attendance before 10:00 AM on remote days.",
      "- Team sync days will continue on Tuesdays and Thursdays.",
      "",
      "Thank you for your continued collaboration.",
      "",
      "Operations & Workplace Team",
    ].join("\n"),
  },
  {
    id: "ann-003",
    title: "Annual Health Checkup Camp",
    department: "Wellness",
    date: "Dec 10, 2026",
    category: "Wellness",
    attachmentName: "Annual_Health_Camp_Schedule.txt",
    summary:
      "Complimentary preventive health checkup camp at the office lounge on Dec 22.",
    content: [
      "Dear Colleagues,",
      "",
      "DataVidwan is organizing an Annual Preventive Health Checkup Camp in partnership with CarePlus Diagnostics on December 22, 2026, from 9:30 AM to 3:30 PM.",
      "",
      "Included Tests:",
      "- Complete Blood Count & Lipid Profile",
      "- Blood Glucose & Thyroid Screening",
      "- General Physician Consultation",
      "",
      "Fasting of 8-10 hours is recommended for morning slots.",
      "",
      "Employee Wellness Committee",
    ].join("\n"),
  },
  {
    id: "ann-004",
    title: "Year-End Holiday & Leave Schedule",
    department: "HR Team",
    date: "Dec 05, 2026",
    category: "Holiday",
    attachmentName: "Year_End_Holiday_Notice_2026.txt",
    summary:
      "Reminder on Christmas Day, Year-End Company Off, and New Year leave approvals.",
    content: [
      "Dear Team,",
      "",
      "As we wrap up 2026, please note the upcoming year-end holidays:",
      "- Dec 25, 2026 (Friday): Christmas Day",
      "- Dec 31, 2026 (Thursday): Year-End Company Off",
      "- Jan 01, 2027 (Friday): New Year's Day",
      "",
      "If you plan to take additional leave between Dec 26 and Dec 30, kindly submit your leave request at least 3 days in advance for smooth sprint handover.",
      "",
      "Wishing everyone a joyful holiday season!",
      "DataVidwan HR Team",
    ].join("\n"),
  },
  {
    id: "ann-005",
    title: "IT Security & Password Hygiene Update",
    department: "IT Security",
    date: "Dec 01, 2026",
    category: "Security",
    attachmentName: "IT_Security_Password_Checklist.txt",
    summary:
      "Quarterly reminder to rotate portal passwords and enable 2FA across work tools.",
    content: [
      "Hi Team,",
      "",
      "As part of our quarterly security review, please ensure your account passwords are at least 8 characters with mixed letters and numbers, and verify two-factor authentication is enabled on your work email.",
      "",
      "You can update your HRMS portal password anytime from the Profile page.",
      "",
      "Stay secure,",
      "IT Security Team",
    ].join("\n"),
  },
];

const DEFAULT_READ_IDS = ["ann-003", "ann-004", "ann-005"];

function readStoredReadIds() {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return DEFAULT_READ_IDS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_READ_IDS;
  } catch {
    return DEFAULT_READ_IDS;
  }
}

export default function Announcements() {
  const navigate = useNavigate();
  const [readIds, setReadIds] = useState(() => readStoredReadIds());
  const [selectedId, setSelectedId] = useState(ANNOUNCEMENTS[0].id);
  const [filter, setFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const persistReadIds = (nextIds) => {
    setReadIds(nextIds);
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(nextIds));
  };

  const handleOpenAnnouncement = (announcement) => {
    setSelectedId(announcement.id);
    if (!readIds.includes(announcement.id)) {
      persistReadIds([...readIds, announcement.id]);
    }
  };

  const handleToggleReadStatus = (id) => {
    if (readIds.includes(id)) {
      persistReadIds(readIds.filter((item) => item !== id));
      toast.success("Marked as unread.");
    } else {
      persistReadIds([...readIds, id]);
      toast.success("Marked as read.");
    }
  };

  const handleMarkAllRead = () => {
    persistReadIds(ANNOUNCEMENTS.map((item) => item.id));
    toast.success("All announcements marked as read.");
  };

  const handleDownload = (announcement, event) => {
    if (event) {
      event.stopPropagation();
    }

    const fileContent = [
      `TITLE: ${announcement.title}`,
      `DEPARTMENT: ${announcement.department}`,
      `CATEGORY: ${announcement.category}`,
      `DATE: ${announcement.date}`,
      "----------------------------------------",
      "",
      announcement.content,
    ].join("\n");

    const blob = new Blob([fileContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = announcement.attachmentName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    toast.success(`Downloaded ${announcement.attachmentName}`);
  };

  const filteredAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return ANNOUNCEMENTS.filter((item) => {
      const isRead = readIds.includes(item.id);
      if (filter === "Unread" && isRead) return false;
      if (filter === "Read" && !isRead) return false;

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [readIds, filter, searchQuery]);

  const activeAnnouncement =
    ANNOUNCEMENTS.find((item) => item.id === selectedId) || ANNOUNCEMENTS[0];
  const isActiveRead = readIds.includes(activeAnnouncement.id);

  const unreadCount = ANNOUNCEMENTS.filter(
    (item) => !readIds.includes(item.id),
  ).length;
  const readCount = ANNOUNCEMENTS.length - unreadCount;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">
            Announcements
          </h1>
          <p className="text-sm text-text-secondary">
            View all read and unread company notices, open details, or download
            copies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
            >
              <CheckCheck size={16} />
              <span>Mark All Read</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate("/employee/dashboard")}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
          >
            <ArrowLeft size={16} />
            <span>Back to Dashboard</span>
          </button>
        </div>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Total Announcements
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {ANNOUNCEMENTS.length}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-accent-background text-secondary">
            <Megaphone size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Unread
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {unreadCount}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-warning/15 text-warning">
            <Mail size={21} />
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border shadow-sm rounded-2xl bg-card border-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Read
            </p>
            <p className="mt-1 text-2xl font-bold text-text-primary">
              {readCount}
            </p>
          </div>
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-success/15 text-success">
            <MailOpen size={21} />
          </div>
        </div>
      </div>

      {/* Main Split View: List + Opened Announcement Reader */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Announcements List */}
        <section className="p-5 border shadow-sm lg:col-span-5 rounded-2xl bg-card border-border space-y-4">
          <div className="relative">
            <Search
              size={16}
              className="absolute -translate-y-1/2 left-3.5 top-1/2 text-text-muted"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search announcements..."
              className="w-full py-2.5 pl-10 pr-4 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {["All", "Unread", "Read"].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-all duration-200 cursor-pointer ${
                  filter === tab
                    ? "bg-secondary text-white border-secondary shadow-sm"
                    : "bg-background text-text-secondary border-border hover:border-secondary/60"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredAnnouncements.length === 0 ? (
              <p className="py-8 text-sm text-center text-text-secondary">
                No announcements match this filter.
              </p>
            ) : (
              filteredAnnouncements.map((item) => {
                const isRead = readIds.includes(item.id);
                const isSelected = item.id === activeAnnouncement.id;

                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenAnnouncement(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleOpenAnnouncement(item);
                      }
                    }}
                    className={`p-4 border rounded-xl transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? "border-secondary ring-2 ring-secondary/20 bg-accent-background/60"
                        : "border-border bg-background hover:border-secondary/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {!isRead && (
                          <span
                            aria-label="Unread"
                            className="w-2.5 h-2.5 rounded-full bg-warning shrink-0"
                          />
                        )}
                        <h3 className="text-sm font-bold text-text-primary">
                          {item.title}
                        </h3>
                      </div>

                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full shrink-0 ${
                          isRead
                            ? "bg-success/15 text-success"
                            : "bg-warning/15 text-warning"
                        }`}
                      >
                        {isRead ? "Read" : "Unread"}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-text-secondary line-clamp-2">
                      {item.summary}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-border/70">
                      <span className="text-[11px] font-medium text-text-muted">
                        {item.department} • {item.date}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => handleDownload(item, e)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors rounded-lg cursor-pointer bg-card border border-border text-text-primary hover:border-secondary hover:text-secondary"
                        title={`Download ${item.attachmentName}`}
                      >
                        <Download size={13} />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Opened Announcement Reader */}
        <section className="p-6 border shadow-sm lg:col-span-7 rounded-2xl bg-card border-border flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 mb-5 border-b border-border">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-accent-background text-secondary">
                    {activeAnnouncement.category}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                      isActiveRead
                        ? "bg-success/15 text-success"
                        : "bg-warning/15 text-warning"
                    }`}
                  >
                    {isActiveRead ? "Read" : "Unread"}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-text-primary">
                  {activeAnnouncement.title}
                </h2>
                <p className="mt-1 text-xs text-text-secondary">
                  Published by {activeAnnouncement.department} on{" "}
                  {activeAnnouncement.date}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleReadStatus(activeAnnouncement.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-background border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
                >
                  {isActiveRead ? <Mail size={14} /> : <MailOpen size={14} />}
                  <span>
                    {isActiveRead ? "Mark as Unread" : "Mark as Read"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload(activeAnnouncement)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
                >
                  <Download size={14} />
                  <span>Download Notice</span>
                </button>
              </div>
            </div>

            <div className="p-5 border rounded-xl bg-background border-border">
              <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-text-primary">
                {activeAnnouncement.content}
              </pre>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 mt-6 border rounded-xl bg-background border-border">
            <div className="flex items-center gap-2.5 text-xs text-text-secondary">
              <FileText size={16} className="text-secondary shrink-0" />
              <span className="font-medium text-text-primary">
                {activeAnnouncement.attachmentName}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleDownload(activeAnnouncement)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer text-secondary hover:text-secondary-hover"
            >
              <Download size={14} />
              <span>Download Attachment</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
