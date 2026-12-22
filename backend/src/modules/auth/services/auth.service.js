import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import { authConfig } from "#src/config/auth";

import { ACCOUNT_STATUS } from "#src/constants/accountStatus";
import { ROLES } from "#src/constants/roles";
import { PERMISSIONS } from "#src/constants/permissions";

import { User } from "#src/modules/users/models/user.model";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Session } from "#src/modules/auth/models/session.model";

import { ApiError } from "#src/utils/ApiError";

import { hashPassword, verifyPassword } from "#src/utils/password";

import { validateRoleAssignment } from "#src/utils/roleAssignment";

import { resolvePermissions } from "#src/utils/permissions";

import { generateAccessToken } from "#src/modules/auth/utils/accessToken";

import {
  generateRefreshToken,
  hashRefreshToken,
  isValidRefreshToken,
} from "#src/modules/auth/utils/refreshToken";

/*
 * Generate a dummy bcrypt hash once during initialization.
 * Used to reduce user enumeration through timing differences.
 */

const DUMMY_PASSWORD_HASH = await hashPassword(randomBytes(32).toString("hex"));

/*
 * Authenticate an existing employee.
 */

export const loginEmployee = async ({ email, password, userAgent }) => {
  /*
   * 1. Retrieve the User account.
   */

  const user = await User.findOne({ email }).select("+passwordHash").lean();

  /*
   * 2. Verify credentials.
   *
   * Always perform a bcrypt comparison, even when
   * the account does not exist.
   */

  const isPasswordValid = await verifyPassword(
    password,
    user?.passwordHash || DUMMY_PASSWORD_HASH,
  );

  if (!user || !isPasswordValid) {
    throw new ApiError(401, "Invalid email or password.");
  }

  /*
   * 3. Verify account status.
   */

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(403, "Your account is not active. Please contact HR.");
  }

  /*
   * 4. Validate assigned roles.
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

  /*
   * Every HRMS employee must have the Employee role.
   */

  if (!roleNames.includes(ROLES.EMPLOYEE)) {
    throw new ApiError(403, "You do not have employee access.");
  }

  /*
   * 5. Resolve effective permissions.
   */

  const permissions = resolvePermissions(roles);

  if (!permissions.includes(PERMISSIONS.DASHBOARD_READ_OWN)) {
    throw new ApiError(403, "You do not have dashboard access.");
  }

  /*
   * 6. Retrieve the linked Employee profile.
   */

  const employee = await Employee.findOne({
    userId: user._id,
  })
    .select("_id employeeCode firstName lastName profileImage designation")
    .lean();

  if (!employee) {
    console.error(
      "[Auth] Missing Employee profile for User:",
      user._id.toString(),
    );

    throw new ApiError(500, "Account configuration error.");
  }

  /*
   * 7. Generate refresh token and session details.
   */

  const { token, tokenHash } = generateRefreshToken();

  const now = new Date();

  const expiresAt = new Date(now.getTime() + authConfig.session.maxAge);

  const sessionId = new mongoose.Types.ObjectId();

  /*
   * Generate the access token before persisting
   * the session to avoid creating a session if
   * JWT generation fails.
   */

  const accessToken = generateAccessToken({
    userId: user._id,
    sessionId,
  });

  /*
   * Normalize optional device metadata.
   */

  const normalizedUserAgent =
    typeof userAgent === "string" ? userAgent.slice(0, 512) : null;

  /*
   * 8. Create session and update lastLoginAt
   * within a database transaction.
   */

  const dbSession = await mongoose.startSession();

  try {
    await dbSession.withTransaction(async () => {
      /*
       * Ensure the account has not been disabled,
       * its password changed, or its role assignments
       * changed during authentication.
       */

      const result = await User.updateOne(
        {
          _id: user._id,
          status: ACCOUNT_STATUS.ACTIVE,
          passwordHash: user.passwordHash,
          roles: user.roles,
        },
        {
          $set: {
            lastLoginAt: now,
          },
        },
        {
          session: dbSession,
          runValidators: true,
        },
      );

      if (result.matchedCount !== 1) {
        throw new ApiError(
          401,
          "Account details have changed. Please log in again.",
        );
      }

      const authSession = new Session({
        _id: sessionId,
        userId: user._id,
        refreshTokenHash: tokenHash,
        expiresAt,
        lastUsedAt: now,
        userAgent: normalizedUserAgent,
      });

      await authSession.save({
        session: dbSession,
      });
    });
  } finally {
    await dbSession.endSession();
  }

  /*
   * 9. Return explicitly selected authentication data.
   */

  return {
    accessToken,
    refreshToken: token,
    expiresAt,

    expiresIn: authConfig.accessToken.expiresIn,

    user: {
      id: user._id.toString(),
      email: user.email,
      status: user.status,

      roles: roleNames,
      permissions,

      employee: {
        id: employee._id.toString(),
        employeeCode: employee.employeeCode,
        firstName: employee.firstName,
        lastName: employee.lastName,
        profileImage: employee.profileImage,
        designation: employee.designation ?? null,
      },
    },
  };
};

export const getCurrentUser = async (auth) => {
  const employee = await Employee.findOne({
    userId: auth.userId,
  })
    .select("_id employeeCode firstName lastName designation")
    .lean();

  if (!employee) {
    throw new ApiError(500, "Employee profile configuration error.");
  }

  return {
    user: {
      id: auth.userId,
      email: auth.email,
      status: auth.status,
      roles: auth.roles,
      permissions: auth.permissions,
    },

    employee: {
      id: employee._id.toString(),
      employeeCode: employee.employeeCode,
      firstName: employee.firstName,
      lastName: employee.lastName,
      designation: employee.designation ?? null,
    },
  };
};

export const refreshSession = async (refreshToken) => {
  // 1. Validate the incoming refresh token.

  if (typeof refreshToken !== "string" || !isValidRefreshToken(refreshToken)) {
    throw new ApiError(401, "Invalid refresh token.");
  }

  const refreshTokenHash = hashRefreshToken(refreshToken);

  // 2. Find the active session.

  const session = await Session.findOne({
    refreshTokenHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .select("_id userId expiresAt")
    .lean();

  if (!session) {
    throw new ApiError(401, "Invalid or expired session.");
  }

  // 3. Verify the current account.

  const user = await User.findById(session.userId)
    .select("_id email status roles")
    .lean();

  if (!user) {
    throw new ApiError(401, "Invalid authentication credentials.");
  }

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw new ApiError(403, "Your account is not active. Please contact HR.");
  }

  // 4. Verify current role assignments.

  let roles;

  try {
    roles = await validateRoleAssignment(user.roles);
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 400) {
      throw new ApiError(500, "Account configuration error.");
    }

    throw error;
  }

  const roleNames = roles.map((role) => role.name);

  if (!roleNames.includes(ROLES.EMPLOYEE)) {
    throw new ApiError(403, "You do not have employee access.");
  }

  const permissions = resolvePermissions(roles);

  if (!permissions.includes(PERMISSIONS.DASHBOARD_READ_OWN)) {
    throw new ApiError(403, "You do not have dashboard access.");
  }

  // 5. Verify the linked employee profile.

  const employeeExists = await Employee.exists({
    userId: user._id,
  });

  if (!employeeExists) {
    throw new ApiError(500, "Employee profile configuration error.");
  }

  // 6. Generate new authentication credentials.

  const { token: newRefreshToken, tokenHash: newRefreshTokenHash } =
    generateRefreshToken();

  const accessToken = generateAccessToken({
    userId: user._id.toString(),
    sessionId: session._id.toString(),
  });

  // 7. Atomically rotate the refresh token.

  const updatedSession = await Session.findOneAndUpdate(
    {
      _id: session._id,
      userId: user._id,
      refreshTokenHash,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        refreshTokenHash: newRefreshTokenHash,
        lastUsedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  )
    .select("_id expiresAt")
    .lean();

  if (!updatedSession) {
    throw new ApiError(401, "Invalid or expired session.");
  }

  // 8. Return the newly generated credentials.

  return {
    accessToken,
    refreshToken: newRefreshToken,
    expiresAt: updatedSession.expiresAt,
  };
};

export const logoutSession = async (refreshToken) => {
  if (typeof refreshToken !== "string" || !isValidRefreshToken(refreshToken)) {
    return;
  }

  const refreshTokenHash = hashRefreshToken(refreshToken);

  await Session.updateOne(
    {
      refreshTokenHash,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    },
  );
};
