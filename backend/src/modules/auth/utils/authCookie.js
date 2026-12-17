import { authConfig } from "#src/config/auth";
import { isValidRefreshToken } from "#src/modules/auth/utils/refreshToken";

/*
 * Set the refresh token cookie.
 */

export const setRefreshTokenCookie = (res, token, expiresAt) => {
  if (!isValidRefreshToken(token)) {
    throw new TypeError("Invalid refresh token.");
  }

  if (!(expiresAt instanceof Date) || !Number.isFinite(expiresAt.getTime())) {
    throw new TypeError("Invalid session expiration date.");
  }

  const maxAge = expiresAt.getTime() - Date.now();

  if (maxAge <= 0) {
    throw new Error("Cannot set a cookie for an expired session.");
  }

  if (maxAge > authConfig.session.maxAge) {
    throw new Error("Cookie expiry exceeds the configured session lifetime.");
  }

  res.cookie(authConfig.cookie.name, token, {
    ...authConfig.cookie.options,
    maxAge,
  });
};

/*
 * Retrieve the refresh token cookie.
 */

export const getRefreshTokenCookie = (req) => {
  return req.cookies?.[authConfig.cookie.name] ?? null;
};

/*
 * Clear the refresh token cookie.
 */

export const clearRefreshTokenCookie = (res) => {
  res.clearCookie(authConfig.cookie.name, authConfig.cookie.options);
};
