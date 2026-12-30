import { PERMISSIONS } from "#src/constants/permissions";

export const ROLES = Object.freeze({
  EMPLOYEE: "EMPLOYEE",
  HR_ADMIN: "HR_ADMIN",
  SUPER_ADMIN: "SUPER_ADMIN",
});

/*
 * Required baseline roles for built-in roles.
 */

export const REQUIRED_ROLES = Object.freeze({
  [ROLES.EMPLOYEE]: Object.freeze([]),

  [ROLES.HR_ADMIN]: Object.freeze([ROLES.EMPLOYEE]),

  [ROLES.SUPER_ADMIN]: Object.freeze([ROLES.EMPLOYEE, ROLES.HR_ADMIN]),
});

/*
 * Default system role definitions.
 * Only EMPLOYEE is implemented in the current phase.
 */

export const SYSTEM_ROLE_DEFINITIONS = Object.freeze({
  [ROLES.EMPLOYEE]: Object.freeze({
    name: ROLES.EMPLOYEE,
    displayName: "Employee",
    description: "Basic employee access permissions.",
    isSystemRole: true,

    permissions: Object.freeze([
      PERMISSIONS.DASHBOARD_READ_OWN,

      PERMISSIONS.PROFILE_READ_OWN,
      PERMISSIONS.PROFILE_UPDATE_OWN,

      PERMISSIONS.DIRECTORY_READ_ALL,

      PERMISSIONS.HOLIDAY_READ_ALL,

      PERMISSIONS.ATTENDANCE_READ_OWN,
      PERMISSIONS.ATTENDANCE_CREATE_OWN,

      PERMISSIONS.LEAVE_READ_OWN,
      PERMISSIONS.LEAVE_CREATE_OWN,
      PERMISSIONS.LEAVE_CANCEL_OWN,

      PERMISSIONS.WORK_REPORT_READ_OWN,
      PERMISSIONS.WORK_REPORT_CREATE_OWN,
      PERMISSIONS.WORK_REPORT_UPDATE_OWN,
      PERMISSIONS.WORK_REPORT_SUBMIT_OWN,
    ]),
  }),
});
