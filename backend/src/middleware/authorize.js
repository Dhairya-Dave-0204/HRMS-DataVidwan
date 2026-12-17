import { ApiError } from "#src/utils/ApiError";
import { PERMISSIONS } from "#src/constants/permissions";

const validPermissions = new Set(Object.values(PERMISSIONS));

export const authorize = (...requiredPermissions) => {
  /*
   * 1. Validate middleware configuration.
   */

  if (requiredPermissions.length === 0) {
    throw new Error("authorize() requires at least one permission.");
  }

  for (const permission of requiredPermissions) {
    if (!validPermissions.has(permission)) {
      throw new Error(`Unknown authorization permission: ${permission}`);
    }
  }

  /*
   * 2. Return authorization middleware.
   */

  return (req, res, next) => {
    /*
     * Verify authentication middleware was executed.
     */

    if (!req.auth) {
      throw new ApiError(401, "Authentication required.");
    }

    /*
     * Verify all required permissions.
     */

    const hasPermission = requiredPermissions.every((permission) =>
      req.auth.permissions.includes(permission),
    );

    if (!hasPermission) {
      throw new ApiError(
        403,
        "You do not have permission to perform this action.",
      );
    }

    return next();
  };
};
