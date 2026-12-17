import { User } from "#src/modules/users/models/user.model";
import { Session } from "#src/modules/auth/models/session.model";

import { ACCOUNT_STATUS } from "#src/constants/accountStatus";
import { ROLES } from "#src/constants/roles";

import { ApiError } from "#src/utils/ApiError";
import { asyncHandler } from "#src/utils/asyncHandler";

import { validateRoleAssignment } from "#src/utils/roleAssignment";
import { resolvePermissions } from "#src/utils/permissions";

import { verifyAccessToken } from "#src/modules/auth/utils/accessToken";

export const authenticate = asyncHandler(async (req, res, next) => {
  /*
   * 1. Extract access token.
   */   

  const authorization = req.get("authorization");

  if (!authorization) {
    throw new ApiError(401, "Authentication required.");
  }

  const match = authorization.match(/^Bearer[ \t]+(\S+)$/i);

  if (!match) {
    throw new ApiError(401, "Invalid authorization header.");
  }

  const token = match[1];

  /*
   * 2. Verify access token.
   */

  const { userId, sessionId } = verifyAccessToken({
    token,
  });

  /*
   * 3. Retrieve current session and user.
   */

  const [session, user] = await Promise.all([
    Session.findOne({
      _id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select("_id userId expiresAt")
      .lean(),

    User.findById(userId).select("_id email status roles").lean(),
  ]);

  /*
   * 4. Verify session and account existence.
   */

  if (!session) {
    throw new ApiError(401, "Invalid or expired session.");
  }

  if (!user) {
    throw new ApiError(401, "Invalid authentication credentials.");
  }

  /*
   * 5. Verify current account status.
   */

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(403, "Your account is not active. Please contact HR.");
  }

  /*
   * 6. Validate current role assignments.
   */

  let roles;

  try {
    roles = await validateRoleAssignment(user.roles);
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 400) {
      console.error(
        "[Auth] Invalid role assignment for User:",
        user._id.toString(),
      );

      throw new ApiError(500, "Account configuration error.");
    }

    throw error;
  }

  const roleNames = roles.map((role) => role.name);

  if (!roleNames.includes(ROLES.EMPLOYEE)) {
    throw new ApiError(403, "You do not have employee access.");
  }

  /*
   * 7. Resolve current effective permissions.
   */

  const permissions = resolvePermissions(roles);

  /*
   * 8. Attach authenticated identity.
   */

  req.auth = {
    userId: user._id.toString(),
    sessionId: session._id.toString(),
    email: user.email,
    status: user.status,
    roles: roleNames,
    permissions,
  };

  /*
   * 9. Continue request execution.
   */

  return next();
});
