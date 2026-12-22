import { ANNOUNCEMENTS } from "@/employee/announcements/data/announcements";
import { readStoredReadIds } from "@/employee/announcements/utils/announcements";

export const TASK_POPUP_SHOWN_KEY = "hrms_today_task_popup_shown";

export function readUnreadAnnouncementCount() {
  const readIds = readStoredReadIds();
  return ANNOUNCEMENTS.filter(({ id }) => !readIds.includes(id)).length;
}
