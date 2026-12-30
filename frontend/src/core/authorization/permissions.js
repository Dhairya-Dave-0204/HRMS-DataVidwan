// Keep identifiers aligned with backend/src/constants/permissions.js.
export const PERMISSIONS = Object.freeze({
  // Dashboard
  DASHBOARD_READ_OWN: "dashboard:read:own",

  // Profile
  PROFILE_READ_OWN: "profile:read:own",
  PROFILE_UPDATE_OWN: "profile:update:own",

  DIRECTORY_READ_ALL: "directory:read:all",

  HOLIDAY_READ_ALL: "holiday:read:all",

  // Attendance
  ATTENDANCE_READ_OWN: "attendance:read:own",
  ATTENDANCE_CREATE_OWN: "attendance:create:own",

  // Leave
  LEAVE_READ_OWN: "leave:read:own",
  LEAVE_CREATE_OWN: "leave:create:own",
  LEAVE_CANCEL_OWN: "leave:cancel:own",

  // Daily work report
  WORK_REPORT_READ_OWN: "work-report:read:own",
  WORK_REPORT_UPDATE_OWN: "work-report:update:own",
  WORK_REPORT_SUBMIT_OWN: "work-report:submit:own",
  WORK_REPORT_CREATE_OWN: "work-report:create:own",
});

export function hasPermission(user, permission) {
  return (
    typeof permission === "string" &&
    permission.length > 0 &&
    Array.isArray(user?.permissions) &&
    user.permissions.includes(permission)
  );
}
