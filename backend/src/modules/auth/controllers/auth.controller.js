import { ApiResponse } from "#src/utils/ApiResponse";
import { ApiError } from "#src/utils/ApiError";
import { asyncHandler } from "#src/utils/asyncHandler";

import {
  loginEmployee,
  getCurrentUser,
  refreshSession,
  logoutSession,
} from "#src/modules/auth/services/auth.service";

import {
  getRefreshTokenCookie,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "#src/modules/auth/utils/authCookie";

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;

  /*
   * Authenticate employee.
   */

  const result = await loginEmployee({
    email,
    password,
    userAgent: req.get("user-agent"),
  });

  /*
   * Set HttpOnly refresh token cookie.
   */

  setRefreshTokenCookie(res, result.refreshToken, result.expiresAt);

  /*
   * Prevent caching of authentication responses.
   */

  res.set("Cache-Control", "no-store");

  /*
   * Return safe authentication data.
   */

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresIn: result.expiresIn,
        user: result.user,
      },
      "Login successful.",
    ),
  );
});

export const getMe = asyncHandler(async (req, res) => {
  const data = await getCurrentUser(req.auth);

  res.set("Cache-Control", "no-store");

  return res
    .status(200)
    .json(
      new ApiResponse(200, data, "Authenticated user retrieved successfully."),
    );
});

export const refresh = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store");

  const refreshToken = getRefreshTokenCookie(req);

  if (!refreshToken) {
    throw new ApiError(401, "Refresh token is required.");
  }

  const result = await refreshSession(refreshToken);

  setRefreshTokenCookie(res, result.refreshToken, result.expiresAt);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresIn: 900,
      },
      "Access token refreshed successfully.",
    ),
  );
});

export const logout = asyncHandler(async (req, res) => {
  res.set("Cache-Control", "no-store");

  const refreshToken = getRefreshTokenCookie(req);

  await logoutSession(refreshToken);

  clearRefreshTokenCookie(res);

  return res.status(200).json(new ApiResponse(200, null, "Logout successful."));
});
