import { PERMISSION_VALUES } from "#src/constants/permissions";

const validPermissions = new Set(PERMISSION_VALUES);

/*
 * Resolve unique and recognized permissions
 * from assigned Role documents.
 */

export const resolvePermissions = (roles) => {
  if (!Array.isArray(roles)) {
    throw new TypeError("Roles must be an array.");
  }

  const permissions = new Set();

  for (const role of roles) {
    if (!role || !Array.isArray(role.permissions)) {
      throw new TypeError("Invalid role permission structure.");
    }

    for (const permission of role.permissions) {
      if (!validPermissions.has(permission)) {
        throw new Error("Role contains an unrecognized permission.");
      }

      permissions.add(permission);
    }
  }

  return [...permissions];
};

/*
 * Check whether all required permissions exist.
 */

export const hasAllPermissions = (userPermissions, requiredPermissions) => {
  if (
    !Array.isArray(userPermissions) ||
    !Array.isArray(requiredPermissions) ||
    requiredPermissions.length === 0
  ) {
    return false;
  }

  const assignedPermissions = new Set(userPermissions);

  return requiredPermissions.every(
    (permission) =>
      validPermissions.has(permission) && assignedPermissions.has(permission),
  );
};

/*
 * Check whether at least one required permission exists.
 */

export const hasAnyPermission = (userPermissions, requiredPermissions) => {
  if (
    !Array.isArray(userPermissions) ||
    !Array.isArray(requiredPermissions) ||
    requiredPermissions.length === 0
  ) {
    return false;
  }

  const assignedPermissions = new Set(userPermissions);

  return requiredPermissions.some(
    (permission) =>
      validPermissions.has(permission) && assignedPermissions.has(permission),
  );
};
