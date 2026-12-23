import { useState } from "react";
import { Download, Search } from "lucide-react";
import { downloadAnnouncement } from "@/employee/announcements/utils/announcements";

export default function AnnouncementList({
  announcements,
  selectedId,
  readIds,
  onOpen,
}) {
  const [filter, setFilter] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const query = searchQuery.trim().toLowerCase();

  const filteredAnnouncements = announcements.filter((item) => {
    const status = readIds.includes(item.id) ? "Read" : "Unread";
    if (filter !== "All" && filter !== status) return false;
    return [item.title, item.department, item.category, item.summary].some(
      (field) => field.toLowerCase().includes(query),
    );
  });

  return (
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
          aria-label="Search announcements"
          placeholder="Search announcements..."
          className="w-full py-2.5 pl-10 pr-4 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {["All", "Unread", "Read"].map((tab) => (
          <button
            key={tab}
            aria-pressed={filter === tab}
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
            const isSelected = item.id === selectedId;

            return (
              <div
                key={item.id}
                className={`relative p-4 border rounded-xl transition-all duration-200 cursor-pointer ${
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
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onOpen(item)}
                        className="text-left cursor-pointer after:absolute after:inset-0"
                      >
                        {item.title}
                      </button>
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
                    onClick={() => downloadAnnouncement(item)}
                    className="relative inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold transition-colors rounded-lg cursor-pointer bg-card border border-border text-text-primary hover:border-secondary hover:text-secondary"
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
  );
}
