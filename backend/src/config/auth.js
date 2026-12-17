import { env } from "#src/config/environment";

const {
  JWT_ACCESS_SECRET,
  JWT_ISSUER,
  JWT_AUDIENCE,
  ACCESS_TOKEN_EXPIRY_SECONDS,
  SESSION_EXPIRY_SECONDS,
  COOKIE_NAME,
  COOKIE_SAME_SITE,
} = env.AUTH;

const isProduction = env.NODE_ENV === "production";

/*
 * Validate JWT signing secret.
 */

if (
  typeof JWT_ACCESS_SECRET !== "string" ||
  !/^[a-fA-F0-9]{128}$/.test(JWT_ACCESS_SECRET)
) {
  throw new Error(
    "JWT_ACCESS_SECRET must be a 128-character hexadecimal secret.",
  );
}

/*
 * Validate JWT issuer and audience.
 */

if (!JWT_ISSUER.trim() || !JWT_AUDIENCE.trim()) {
  throw new Error("JWT issuer and audience must not be empty.");
}

/*
 * Validate token expiry durations.
 */

if (
  !Number.isSafeInteger(ACCESS_TOKEN_EXPIRY_SECONDS) ||
  ACCESS_TOKEN_EXPIRY_SECONDS <= 0
) {
  throw new Error("Invalid access token expiry duration.");
}

if (
  !Number.isSafeInteger(SESSION_EXPIRY_SECONDS) ||
  SESSION_EXPIRY_SECONDS <= ACCESS_TOKEN_EXPIRY_SECONDS ||
  SESSION_EXPIRY_SECONDS > 30 * 24 * 60 * 60
) {
  throw new Error("Invalid session expiry duration.");
}

/*
 * Validate cookie configuration.
 */

const sameSite = COOKIE_SAME_SITE.trim().toLowerCase();

if (!["strict", "lax", "none"].includes(sameSite)) {
  throw new Error("Invalid authentication cookie SameSite value.");
}

if (sameSite === "none" && !isProduction) {
  throw new Error("SameSite=None requires a Secure cookie and HTTPS.");
}

if (!/^[a-zA-Z0-9_-]+$/.test(COOKIE_NAME)) {
  throw new Error("Invalid authentication cookie name.");
}

/*
 * Centralized authentication configuration.
 */

export const authConfig = Object.freeze({
  accessToken: Object.freeze({
    secret: JWT_ACCESS_SECRET,
    algorithm: "HS256",
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: ACCESS_TOKEN_EXPIRY_SECONDS,
  }),

  refreshToken: Object.freeze({
    bytes: 32,
    hashAlgorithm: "sha256",
  }),

  session: Object.freeze({
    expiresIn: SESSION_EXPIRY_SECONDS,
    maxAge: SESSION_EXPIRY_SECONDS * 1000,
  }),

  cookie: Object.freeze({
    name: COOKIE_NAME,

    options: Object.freeze({
      httpOnly: true,
      secure: isProduction,
      sameSite,
      path: "/api/v1/auth",
    }),
  }),
});
