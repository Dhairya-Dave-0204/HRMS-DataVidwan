import mongoose from "mongoose";

import { Role } from "#src/modules/roles/models/role.model";
import { REQUIRED_ROLES } from "#src/constants/roles";
import { ApiError } from "#src/utils/ApiError";

export const validateRoleAssignment = async (
  roleIds,
  { session = null } = {},
) => {
  if (!Array.isArray(roleIds) || roleIds.length === 0) {
    throw new ApiError(400, "At least one role is required.");
  }

  const normalizedRoleIds = roleIds.map((id) => {
    if (!mongoose.isObjectIdOrHexString(id)) {
      throw new ApiError(400, "Invalid role identifier.");
    }

    return id.toString().toLowerCase();
  });

  const uniqueRoleIds = [...new Set(normalizedRoleIds)];

  if (uniqueRoleIds.length !== roleIds.length) {
    throw new ApiError(400, "Duplicate roles are not allowed.");
  }

  const roles = await Role.find({
    _id: { $in: uniqueRoleIds },
  })
    .select("_id name permissions")
    .session(session)
    .lean();

  if (roles.length !== uniqueRoleIds.length) {
    throw new ApiError(400, "One or more assigned roles do not exist.");
  }

  const assignedRoleNames = new Set(roles.map((role) => role.name));

  for (const role of roles) {
    const requiredRoles = REQUIRED_ROLES[role.name] || [];

    const missingRoles = requiredRoles.filter(
      (requiredRole) => !assignedRoleNames.has(requiredRole),
    );

    if (missingRoles.length > 0) {
      throw new ApiError(
        400,
        `Role ${role.name} requires: ${missingRoles.join(", ")}.`,
      );
    }
  }

  return roles;
};
