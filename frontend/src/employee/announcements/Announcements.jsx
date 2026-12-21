import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, CheckCheck } from "lucide-react";

import {
  AnnouncementList,
  AnnouncementReader,
  AnnouncementSummary,
} from "@/employee/announcements/components/announcementComponent.index";

import { ANNOUNCEMENTS } from "@/employee/announcements/data/announcements";
import {
  readStoredReadIds,
  saveReadIds,
} from "@/employee/announcements/utils/announcements";

export default function Announcements() {
  const [readIds, setReadIds] = useState(readStoredReadIds);
  const [selected, setSelected] = useState(ANNOUNCEMENTS[0]);
  const isRead = readIds.includes(selected.id);
  const unreadCount = ANNOUNCEMENTS.filter(
    (item) => !readIds.includes(item.id),
  ).length;

  function updateReadIds(ids) {
    setReadIds(ids);
    saveReadIds(ids);
  }

  function openAnnouncement(item) {
    setSelected(item);
    if (!readIds.includes(item.id)) updateReadIds([...readIds, item.id]);
  }

  function toggleRead() {
    updateReadIds(
      isRead
        ? readIds.filter((id) => id !== selected.id)
        : [...readIds, selected.id],
    );
    toast.success(isRead ? "Marked as unread." : "Marked as read.");
  }

  function markAllRead() {
    updateReadIds(ANNOUNCEMENTS.map((item) => item.id));
    toast.success("All announcements marked as read.");
  }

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
              onClick={markAllRead}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95"
            >
              <CheckCheck size={16} />
              <span>Mark All Read</span>
            </button>
          )}

          <Link
            to="/employee/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-all duration-200 border rounded-xl cursor-pointer bg-surface border-border text-text-primary hover:border-secondary hover:text-secondary active:scale-95"
          >
            <ArrowLeft size={16} />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>

      <AnnouncementSummary total={ANNOUNCEMENTS.length} unread={unreadCount} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <AnnouncementList
          announcements={ANNOUNCEMENTS}
          selectedId={selected.id}
          readIds={readIds}
          onOpen={openAnnouncement}
        />
        <AnnouncementReader
          announcement={selected}
          isRead={isRead}
          onToggle={toggleRead}
        />
      </div>
    </div>
  );
}
