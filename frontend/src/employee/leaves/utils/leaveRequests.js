import { DEFAULT_LEAVE_REQUESTS } from "@/employee/leaves/data/leaves";

const storageKey = (userId) => "hrms_demo_leave_requests:" + userId;

export function readLeaveRequests(userId) {
  try {
    const requests = JSON.parse(localStorage.getItem(storageKey(userId)));
    return Array.isArray(requests) ? requests : DEFAULT_LEAVE_REQUESTS;
  } catch {
    return DEFAULT_LEAVE_REQUESTS;
  }
}

export function saveLeaveRequests(userId, requests) {
  localStorage.setItem(storageKey(userId), JSON.stringify(requests));
}

// Date inputs use ISO calendar dates. Count both endpoints.
export function leaveDays(fromDate, toDate) {
  return (Date.parse(toDate) - Date.parse(fromDate)) / 86400000 + 1;
}
