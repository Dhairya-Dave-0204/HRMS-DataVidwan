
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import { authConfig } from "#src/config/auth";

import {
  generateAccessToken,
  verifyAccessToken,
} from "#src/modules/auth/utils/accessToken";

import {
  generateRefreshToken,
  hashRefreshToken,
  isValidRefreshToken,
} from "#src/modules/auth/utils/refreshToken";

import {
  setRefreshTokenCookie,
  getRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "#src/modules/auth/utils/authCookie";

import {
  resolvePermissions,
  hasAllPermissions,
  hasAnyPermission,
} from "#src/utils/permissions";

import { PERMISSIONS } from "#src/constants/permissions";

let passed = 0;
let failed = 0;

const test = (name, callback) => {
  try {
    callback();

    passed++;

    console.log(`[PASS] ${name}`);
  } catch (error) {
    failed++;

    console.error(`[FAIL] ${name}`);
    console.error(error.message);
  }
};

const isUnauthorized = (error) =>
  error.statusCode === 401;

const userId = new mongoose.Types.ObjectId();
const sessionId = new mongoose.Types.ObjectId();

/*
 * Access token tests.
 */

console.log("\n--- Access Token Tests ---");

const accessToken = generateAccessToken({
  userId,
  sessionId,
});

test("Generate access token", () => {
  assert.equal(typeof accessToken, "string");
  assert.equal(accessToken.split(".").length, 3);
});

test("Verify valid access token", () => {
  const payload = verifyAccessToken(accessToken);

  assert.equal(payload.userId, userId.toString());

  assert.equal(
    payload.sessionId,
    sessionId.toString(),
  );

  assert.equal(
    payload.expiresAt - payload.issuedAt,
    authConfig.accessToken.expiresIn,
  );
});

test("Reject missing access token", () => {
  assert.throws(
    () => verifyAccessToken(null),
    isUnauthorized,
  );
});

test("Reject malformed access token", () => {
  assert.throws(
    () => verifyAccessToken("invalid-token"),
    isUnauthorized,
  );
});

test("Reject tampered access token", () => {
  const [header, payload, signature] =
    accessToken.split(".");

  const modifiedSignature =
    (signature[0] === "A" ? "B" : "A") +
    signature.slice(1);

  assert.throws(
    () =>
      verifyAccessToken(
        `${header}.${payload}.${modifiedSignature}`,
      ),
    isUnauthorized,
  );
});

test("Reject invalid user identifier", () => {
  assert.throws(() =>
    generateAccessToken({
      userId: "invalid-id",
      sessionId,
    }),
  );
});

const createTestJWT = (payload = {}, options = {}) => {
  return jwt.sign(
    {
      sid: sessionId.toString(),
      type: "access",
      ...payload,
    },
    authConfig.accessToken.secret,
    {
      algorithm: authConfig.accessToken.algorithm,
      issuer: authConfig.accessToken.issuer,
      audience: authConfig.accessToken.audience,
      subject: userId.toString(),
      expiresIn: 60,
      ...options,
    },
  );
};

test("Reject expired access token", () => {
  const token = createTestJWT(
    {},
    { expiresIn: -1 },
  );

  assert.throws(
    () => verifyAccessToken(token),
    isUnauthorized,
  );
});

test("Reject incorrect token issuer", () => {
  const token = createTestJWT(
    {},
    { issuer: "invalid-issuer" },
  );

  assert.throws(
    () => verifyAccessToken(token),
    isUnauthorized,
  );
});

test("Reject incorrect token audience", () => {
  const token = createTestJWT(
    {},
    { audience: "invalid-audience" },
  );

  assert.throws(
    () => verifyAccessToken(token),
    isUnauthorized,
  );
});

test("Reject incorrect token type", () => {
  const token = createTestJWT({
    type: "refresh",
  });

  assert.throws(
    () => verifyAccessToken(token),
    isUnauthorized,
  );
});

test("Reject unsupported signing algorithm", () => {
  const token = createTestJWT(
    {},
    { algorithm: "HS384" },
  );

  assert.throws(
    () => verifyAccessToken(token),
    isUnauthorized,
  );
});

/*
 * Refresh token tests.
 */

console.log("\n--- Refresh Token Tests ---");

const refreshToken = generateRefreshToken();

test("Generate valid refresh token", () => {
  assert.equal(
    isValidRefreshToken(refreshToken.token),
    true,
  );

  assert.equal(refreshToken.token.length, 64);
});

test("Generate valid SHA-256 hash", () => {
  assert.match(
    refreshToken.tokenHash,
    /^[a-f0-9]{64}$/,
  );
});

test("Refresh token hashing is deterministic", () => {
  assert.equal(
    hashRefreshToken(refreshToken.token),
    refreshToken.tokenHash,
  );
});

test("Raw token and stored hash are different", () => {
  assert.notEqual(
    refreshToken.token,
    refreshToken.tokenHash,
  );
});

test("Generate independent refresh tokens", () => {
  const anotherToken = generateRefreshToken();

  assert.notEqual(
    refreshToken.token,
    anotherToken.token,
  );
});

test("Reject invalid refresh token", () => {
  assert.throws(
    () => hashRefreshToken("invalid-token"),
    isUnauthorized,
  );
});

/*
 * Cookie tests using a mock response object.
 */

console.log("\n--- Authentication Cookie Tests ---");

let cookieData;
let clearedCookieData;

const mockResponse = {
  cookie(name, value, options) {
    cookieData = { name, value, options };
  },

  clearCookie(name, options) {
    clearedCookieData = { name, options };
  },
};

test("Set refresh token cookie", () => {
  const expiresAt = new Date(
    Date.now() + authConfig.session.maxAge,
  );

  setRefreshTokenCookie(
    mockResponse,
    refreshToken.token,
    expiresAt,
  );

  assert.equal(
    cookieData.name,
    authConfig.cookie.name,
  );

  assert.equal(
    cookieData.value,
    refreshToken.token,
  );

  assert.equal(
    cookieData.options.httpOnly,
    true,
  );

  assert.equal(
    cookieData.options.path,
    "/api/v1/auth",
  );

  assert.ok(cookieData.options.maxAge > 0);

  assert.ok(
    cookieData.options.maxAge <=
      authConfig.session.maxAge,
  );
});

test("Read refresh token cookie", () => {
  const mockRequest = {
    cookies: {
      [authConfig.cookie.name]: refreshToken.token,
    },
  };

  assert.equal(
    getRefreshTokenCookie(mockRequest),
    refreshToken.token,
  );
});

test("Handle missing refresh token cookie", () => {
  assert.equal(getRefreshTokenCookie({}), null);
});

test("Reject expired session cookie", () => {
  assert.throws(() =>
    setRefreshTokenCookie(
      mockResponse,
      refreshToken.token,
      new Date(Date.now() - 1000),
    ),
  );
});

test("Clear refresh token cookie", () => {
  clearRefreshTokenCookie(mockResponse);

  assert.equal(
    clearedCookieData.name,
    authConfig.cookie.name,
  );

  assert.deepEqual(
    clearedCookieData.options,
    authConfig.cookie.options,
  );

  assert.equal(
    "maxAge" in clearedCookieData.options,
    false,
  );
});

/*
 * Permission tests.
 */

console.log("\n--- Permission Tests ---");

const roles = [
  {
    permissions: [
      PERMISSIONS.DASHBOARD_READ_OWN,
      PERMISSIONS.PROFILE_READ_OWN,
    ],
  },
  {
    permissions: [
      PERMISSIONS.PROFILE_READ_OWN,
      PERMISSIONS.PROFILE_UPDATE_OWN,
    ],
  },
];

const permissions = resolvePermissions(roles);

test("Resolve unique permissions", () => {
  assert.equal(permissions.length, 3);
});

test("Reject unknown permission", () => {
  assert.throws(() =>
    resolvePermissions([
      {
        permissions: ["invalid:permission:all"],
      },
    ]),
  );
});

test("Check all required permissions", () => {
  assert.equal(
    hasAllPermissions(permissions, [
      PERMISSIONS.PROFILE_READ_OWN,
      PERMISSIONS.PROFILE_UPDATE_OWN,
    ]),
    true,
  );
});

test("Reject missing required permission", () => {
  assert.equal(
    hasAllPermissions(permissions, [
      PERMISSIONS.PROFILE_READ_OWN,
      PERMISSIONS.LEAVE_CREATE_OWN,
    ]),
    false,
  );
});

test("Check any required permission", () => {
  assert.equal(
    hasAnyPermission(permissions, [
      PERMISSIONS.PROFILE_READ_OWN,
      PERMISSIONS.LEAVE_CREATE_OWN,
    ]),
    true,
  );
});

test("Reject empty required permissions", () => {
  assert.equal(
    hasAllPermissions(permissions, []),
    false,
  );

  assert.equal(
    hasAnyPermission(permissions, []),
    false,
  );
});

/*
 * Final test results.
 */

console.log("\n--- Authentication Test Summary ---");

console.log(`Passed: ${passed}`);
console.log(`Failed: ${failed}`);
console.log(`Total: ${passed + failed}`);

if (failed > 0) {
  process.exitCode = 1;
} else {
  console.log("All authentication utility tests passed.");
}
