import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import { authConfig } from "#src/config/auth";
import { ApiError } from "#src/utils/ApiError";

/*
 * Generate a signed JWT access token.
 */

export const generateAccessToken = ({ userId, sessionId }) => {
  if (
    !mongoose.isObjectIdOrHexString(userId) ||
    !mongoose.isObjectIdOrHexString(sessionId)
  ) {
    throw new TypeError("Valid user and session identifiers are required.");
  }

  const { secret, algorithm, issuer, audience, expiresIn } =
    authConfig.accessToken;

  return jwt.sign(
    {
      sid: sessionId.toString(),
      type: "access",
    },
    secret,
    {
      algorithm,
      issuer,
      audience,
      expiresIn,
      subject: userId.toString(),
    },
  );
};

/*
 * Verify and decode an access token.
 */

export const verifyAccessToken = (token) => {
  if (typeof token !== "string" || !token.trim() || token.length > 4096) {
    throw new ApiError(401, "Invalid access token.");
  }

  const { secret, algorithm, issuer, audience } = authConfig.accessToken;

  let payload;

  try {
    payload = jwt.verify(token, secret, {
      algorithms: [algorithm],
      issuer,
      audience,
    });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new ApiError(401, "Access token expired.");
    }

    if (
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.NotBeforeError
    ) {
      throw new ApiError(401, "Invalid access token.");
    }

    throw error;
  }

  /*
   * Validate the expected payload structure.
   */

  if (
    !payload ||
    typeof payload !== "object" ||
    payload.type !== "access" ||
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string" ||
    !mongoose.isObjectIdOrHexString(payload.sub) ||
    !mongoose.isObjectIdOrHexString(payload.sid) ||
    !Number.isSafeInteger(payload.iat) ||
    !Number.isSafeInteger(payload.exp) ||
    payload.exp <= payload.iat
  ) {
    throw new ApiError(401, "Invalid access token payload.");
  }

  return {
    userId: payload.sub,
    sessionId: payload.sid,
    issuedAt: payload.iat,
    expiresAt: payload.exp,
  };
};
