import { randomBytes, createHash } from "node:crypto";

import { authConfig } from "#src/config/auth";
import { ApiError } from "#src/utils/ApiError";

/*
 * Validate refresh token format.
 */

export const isValidRefreshToken = (token) => {
  if (typeof token !== "string") {
    return false;
  }

  const expectedLength = authConfig.refreshToken.bytes * 2;

  return token.length === expectedLength && /^[a-f0-9]+$/.test(token);
};

/*
 * Hash a refresh token using SHA-256.
 */

export const hashRefreshToken = (token) => {
  if (!isValidRefreshToken(token)) {
    throw new ApiError(401, "Invalid refresh token.");
  }

  return createHash(authConfig.refreshToken.hashAlgorithm)
    .update(token, "utf8")
    .digest("hex");
};

/*
 * Generate a new refresh token and its hash.
 */

export const generateRefreshToken = () => {
  const token = randomBytes(authConfig.refreshToken.bytes).toString("hex");

  return {
    token,
    tokenHash: hashRefreshToken(token),
  };
};
