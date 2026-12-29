import { fixture, payload } from "./leaveFixture.js";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import { User } from "#src/modules/users/models/user.model";
import { Session } from "#src/modules/auth/models/session.model";
import { Role } from "#src/modules/roles/models/role.model";
import { REQUIRED_ROLES } from "#src/constants/roles";
import { PERMISSIONS } from "#src/constants/permissions";

// Isolate signing and network configuration in this test process.
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused";
process.env.NODE_ENV = "test";
const { default: app } = await import("#src/app");
const { generateAccessToken } = await import("#src/modules/auth/utils/accessToken");
let userId;
const sessionId = new mongoose.Types.ObjectId();
const read = PERMISSIONS.LEAVE_READ_OWN;
const create = PERMISSIONS.LEAVE_CREATE_OWN;
let server;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
});
after(() => server.close());

function setup(t, permissions, role = "EMPLOYEE") {
  const db = fixture(t);
  userId = db.userId;
  const roles = [...REQUIRED_ROLES[role], role].map((name) => ({
    _id: new mongoose.Types.ObjectId(), name, permissions: name === "EMPLOYEE" ? permissions : [],
  }));
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-23T04:30:00Z") });
  t.mock.method(Session.collection, "findOne", async () => ({ _id: sessionId, userId }));
  t.mock.method(User.collection, "findOne", async () => ({
    _id: userId, status: "ACTIVE", roles: roles.map(({ _id }) => _id),
  }));
  t.mock.method(Role.collection, "find", () => ({
    toArray: async () => roles,
  }));
  return db;
}

async function request(path, expected, options = {}) {
  const headers = {};
  if (options.auth !== false) {
    headers.authorization = "Bearer " + (options.token ?? generateAccessToken({ userId, sessionId }));
  }
  if (options.body !== undefined) headers["content-type"] = options.type ?? "application/json";
  const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1/leaves" + path, {
    method: options.method ?? (path.startsWith("/types") ? "GET" : "POST"), headers, body: options.body,
  });
  const result = await response.json();
  assert.equal(response.status, expected, result.message);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(result.success, expected < 400);
  assert.equal(result.statusCode, expected);
  return result;
}

const body = JSON.stringify(payload);

test("authentication and permission checks precede parsing", async (t) => {
  const db = setup(t, [read]);
  await request("/types", 401, { auth: false });
  await request("", 401, { token: "bad" });
  await request("/preview", 403, { body: "{" });
  await request("", 403, { body });
  const { data } = await request("/types", 200);
  assert.deepEqual(data.leaveTypes.map(x => x.annualEntitlementDays), [10, 5, 5, null]);
  assert.equal(data.timezone, "Asia/Kolkata");
  assert.deepEqual(db.calls, []);
});

test("strict JSON and query contracts", async (t) => {
  const db = setup(t, [create]);
  await request("/types", 403);
  for (const path of ["", "/preview"]) {
    await request(path + "?employeeId=other", 400, { body });
    await request(path, 415, { body, type: "text/plain" });
    for (const invalid of ["{", "null", "[]", "{}", JSON.stringify({ ...payload, status: "APPROVED" })]) {
      await request(path, 400, { body: invalid });
    }
  }
  assert.deepEqual(db.calls, []);
});

test("preview and submit serialize public days and block duplicates", async (t) => {
  const db = setup(t, [read, create]);
  await request("/types?year=2027", 400);
  for (const action of ["approve", "reject", "cancel"]) {
    await request("/" + db.employeeId + "/" + action, 404, { body });
  }
  assert.deepEqual(db.calls, []);
  const preview = (await request("/preview", 200, { body })).data;
  assert.equal(preview.canApply, true);
  assert.equal(db.attempts, 0);
  const result = (await request("", 201, { body })).data;
  assert.equal(result.request.status, "PENDING");
  assert.equal(result.request.totalDays, 3);
  assert.equal(result.balance.availableDays, preview.balance.availableAfterSubmissionDays);
  assert.doesNotMatch(JSON.stringify([preview, result]), /_id|__v|employeeId|Units|policySnapshot|Coordination/);
  const blocked = (await request("/preview", 200, { body })).data;
  assert.equal(blocked.canApply, false);
  const error = await request("", 409, { body });
  assert.deepEqual(error.errors, blocked.conflicts);
  assert.doesNotMatch(JSON.stringify(error), /Personal commitments/);
  assert.equal(db.requests.length, 1);
});

test("missing employee and unsupported transactions fail safely", async (t) => {
  const db = setup(t, [create]);
  db.employee = null;
  await request("/preview", 404, { body });
  await request("", 404, { body });
  db.unsupported = true;
  await request("", 503, { body });
  assert.equal(db.requests.length, 0);
});

const get = { method: "GET" };
const patch = { method: "PATCH" };
const cancel = PERMISSIONS.LEAVE_CANCEL_OWN;

test("new routes require their own permissions before validation", async t => {
  const db = setup(t, [create]);
  for (const path of ["", "/balances", "/bad"]) {
    await request(path, 401, { ...get, auth: false });
    await request(path, 403, get);
  }
  await request("/bad/cancel", 401, { ...patch, auth: false });
  await request("/bad/cancel", 403, { ...patch, body: "{" });
  assert.deepEqual(db.calls, []);
});

test("read and cancel contracts, safe ownership, static routes, validation and replay", async t => {
  const db = setup(t, [read, create, cancel]);
  const key = "/" + (await request("", 201, { body })).data.request.id;
  const path = key + "/cancel";
  await request("/balances", 200, get);
  await request("?year=2027", 200, get);
  await request(key, 200, get);
  for (const bad of ["/bad", "/balances?year=2027&year=2027", "?status[]=PENDING",
    "?page=1&page=2", key + "?employeeId=x"]) await request(bad, 400, get);
  for (const bad of ["null","[]","1","false","{", '{"cancelledBy":"other"}','{"status":"CANCELLED"}']) {
    await request(path, 400, { ...patch, body: bad });
  }
  await request(path, 415, { ...patch, body: "x", type: "text/plain" });
  await request(path, 413, { ...patch, body: "x".repeat(17000) });
  await request(path + "?year=2027", 400, patch);
  await request("/bad/cancel", 400, patch);
  const other = new mongoose.Types.ObjectId();
  db.requests.push({ ...db.requests[0], _id: other, employeeId: other });
  for (const target of [other, new mongoose.Types.ObjectId()]) {
    const missing = await request("/" + target, 404, get);
    assert.deepEqual(await request("/" + target + "/cancel", 404, patch), missing);
  }
  for (const action of ["approve", "reject"]) await request(key + "/" + action, 404, patch);
  const result = await request(path, 200, patch);
  assert.equal(result.data.request.status, "CANCELLED");
  assert.doesNotMatch(JSON.stringify(result), /cancelledBy|reviewedBy|policySnapshot|employeeId|__v/);
  await request(path, 409, { ...patch, body: "{}" });
  db.unsupported = true;
  await request(path, 503, patch);
});
