import toast from "react-hot-toast";
import { DEFAULT_READ_IDS } from "@/employee/announcements/data/announcements";

const READ_STORAGE_KEY = "hrms_demo_read_announcements";

export function readStoredReadIds() {
  try {
    const raw = localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return DEFAULT_READ_IDS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_READ_IDS;
  } catch {
    return DEFAULT_READ_IDS;
  }
}

export function saveReadIds(ids) {
  try {
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(ids));
    window.dispatchEvent(new Event("announcements:read-change"));
  } catch {
    toast.error("Read status could not be saved on this device.");
  }
}

export function subscribeToReadChanges(notify) {
  window.addEventListener("announcements:read-change", notify);
  return () => window.removeEventListener("announcements:read-change", notify);
}

export function downloadAnnouncement(announcement) {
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
}
