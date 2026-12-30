export const PERMISSIONS = Object.freeze({
  // Dashboard
  DASHBOARD_READ_OWN: "dashboard:read:own",

  // Profile
  PROFILE_READ_OWN: "profile:read:own",
  PROFILE_UPDATE_OWN: "profile:update:own",

  // Employee directory
  DIRECTORY_READ_ALL: "directory:read:all",

  // Organization holidays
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

export const PERMISSION_VALUES = Object.freeze(Object.values(PERMISSIONS));
