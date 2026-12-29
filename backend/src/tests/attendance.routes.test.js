import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import { User } from "#src/modules/users/models/user.model";
import { Session } from "#src/modules/auth/models/session.model";
import { Role } from "#src/modules/roles/models/role.model";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Holiday } from "#src/modules/holidays/models/holiday.model";
import { Attendance } from "#src/modules/attendance/models/attendance.model";
import { REQUIRED_ROLES } from "#src/constants/roles";
import { PERMISSIONS } from "#src/constants/permissions";

// Isolate signing and network configuration in this test process.
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused";
process.env.NODE_ENV = "test";
const { default: app } = await import("#src/app");
const { generateAccessToken } =
  await import("#src/modules/auth/utils/accessToken");
const userId = new mongoose.Types.ObjectId();
const sessionId = new mongoose.Types.ObjectId();
const employeeId = new mongoose.Types.ObjectId();
const read = PERMISSIONS.ATTENDANCE_READ_OWN;
const create = PERMISSIONS.ATTENDANCE_CREATE_OWN;
let server;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
});
after(() => server.close());

function setup(t, permissions, role = "EMPLOYEE") {
  t.mock.method(LeaveRequest.collection, "find", () => ({
    toArray: async () => [],
  }));
  class MockSession {
    withTransaction(work) {
      return work();
    }
    endSession() {}
    inTransaction() {
      return true;
    }
  }
  const session = new MockSession();
  t.mock.method(mongoose, "startSession", async () => session);
  const roles = [...REQUIRED_ROLES[role], role].map((name) => ({
    _id: new mongoose.Types.ObjectId(),
    name,
    permissions: name === "EMPLOYEE" ? permissions : [],
  }));
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.parse("2026-12-23T04:30:00Z"),
  });
  t.mock.method(Session.collection, "findOne", async () => ({
    _id: sessionId,
    userId,
  }));
  t.mock.method(User.collection, "findOne", async () => ({
    _id: userId,
    status: "ACTIVE",
    roles: roles.map(({ _id }) => _id),
  }));
  t.mock.method(Role.collection, "find", () => ({
    toArray: async () => roles,
  }));
  t.mock.method(
    Employee.collection,
    "findOneAndUpdate",
    async (filter, update, options) => {
      assert.equal(options.session, session);
      assert.equal(String(filter.userId), String(userId));
      return {
        _id: employeeId,
        attendanceStartDate: new Date("2026-12-23"),
        leaveCoordinationVersion: 1,
      };
    },
  );
  return t.mock.method(Employee.collection, "findOne", async (filter) => {
    assert.equal(String(filter.userId), String(userId));
    return { _id: employeeId, attendanceStartDate: new Date("2026-12-23") };
  });
}

async function request(path, expected, options = {}) {
  const headers = {};
  if (options.auth !== false) {
    headers.authorization =
      "Bearer " + (options.token ?? generateAccessToken({ userId, sessionId }));
  }
  if (options.body !== undefined)
    headers["content-type"] = options.type ?? "application/json";
  const response = await fetch(
    "http://127.0.0.1:" + server.address().port + "/api/v1/attendance/" + path,
    {
      method:
        path.startsWith("today") || path.startsWith("history") ? "GET" : "POST",
      headers,
      body: options.body,
    },
  );
  const result = await response.json();
  assert.equal(response.status, expected, result.message);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(result.success, expected < 400);
  assert.equal(result.statusCode, expected);
  return result;
}

test("authentication and read permission never grant creation implicitly", async (t) => {
  const employee = setup(t, [read]);
  await request("today", 401, { auth: false });
  await request("clock-in", 401, { token: "invalid" });
  await request("clock-in", 403);
  await request("clock-out", 403, { body: "{}" });
  assert.equal(employee.mock.callCount(), 0);
});

test("create permission alone cannot read today's attendance", async (t) => {
  const employee = setup(t, [create]);
  await request("today", 403);
  assert.equal(employee.mock.callCount(), 0);
});

test("unsupported queries and action bodies are rejected before employee lookup", async (t) => {
  const employee = setup(t, [read, create]);
  for (const path of ["today", "clock-in", "clock-out"]) {
    for (const key of ["employeeId", "userId", "date", "year", "month"]) {
      const result = await request(path + "?" + key + "=x", 400);
      assert.equal(result.errors[0].field, key);
    }
  }
  for (const path of ["clock-in", "clock-out"]) {
    for (const body of [
      "null",
      "1",
      "true",
      "[]",
      '"text"',
      '{"employeeId":"other"}',
    ]) {
      assert.equal(
        (await request(path, 400, { body })).message,
        "Validation failed.",
      );
    }
    const fields = [
      "employeeId",
      "userId",
      "date",
      "clockInAt",
      "clockOutAt",
      "workingDurationSeconds",
      "classification",
      "isLate",
      "policySnapshot",
      "status",
    ];
    const body = JSON.stringify(
      Object.fromEntries(fields.map((field) => [field, 1])),
    );
    const result = await request(path, 400, { body });
    assert.deepEqual(
      result.errors.map((error) => error.field),
      fields,
    );
    await request(path, 415, { body: "x", type: "text/plain" });
    await request(path, 415, {
      body: "date=x",
      type: "application/x-www-form-urlencoded",
    });
    assert.equal(
      (await request(path, 400, { body: "{" })).message,
      "Invalid JSON request body.",
    );
  }
  assert.equal(employee.mock.callCount(), 0);
});

test("HTTP daily lifecycle uses actual Mongoose casting and isolated collection doubles", async (t) => {
  setup(t, [read, create]);
  let row = null;
  t.mock.method(Holiday.collection, "findOne", async (filter) => {
    assert.deepEqual(filter.date, new Date("2026-12-23"));
    return null;
  });
  t.mock.method(Attendance.collection, "findOne", async (filter) => {
    assert.equal(String(filter.employeeId), String(employeeId));
    return row;
  });
  t.mock.method(Attendance.collection, "insertOne", async (input) => {
    assert.equal(row, null);
    row = input;
    return { acknowledged: true, insertedId: row._id };
  });
  t.mock.method(
    Attendance.collection,
    "findOneAndUpdate",
    async (filter, update) => {
      assert.deepEqual(filter._id, row._id);
      assert.deepEqual(filter.employeeId, employeeId);
      assert.equal(filter.clockOutAt, null);
      row = { ...row, ...update.$set };
      return row;
    },
  );
  const today = await request("today", 200);
  assert.equal(today.data.canClockIn, true);
  assert.equal(today.message, "Today's attendance retrieved successfully.");
  await request("clock-out", 409);
  const opened = await request("clock-in", 201);
  assert.equal(opened.message, "Clock-in successful.");
  assert.equal(opened.data.status, "CLOCKED_IN");
  await request("clock-in", 409, { body: "{}" });
  t.mock.timers.tick(25200000);
  const closed = await request("clock-out", 200, { body: "{}" });
  assert.equal(closed.message, "Clock-out successful.");
  assert.equal(closed.data.attendance.classification, "PRESENT");
  assert.equal(closed.data.attendance.workingDurationSeconds, 25200);
  await request("clock-out", 409);
  assert.deepEqual((await request("today", 200)).data, closed.data);
});

test("history requires authentication and explicit read permission", async (t) => {
  const employee = setup(t, [create]);
  await request("history", 401, { auth: false });
  await request("history", 401, { token: "invalid" });
  await request("history?month=13", 403);
  assert.equal(employee.mock.callCount(), 0);
});

test("history rejects duplicate, nested and unsupported parameters before reads", async (t) => {
  const employee = setup(t, [read]);
  for (const query of [
    "year=2026&year=2026",
    "month=1&month=2",
    "year[]=2026",
    "month[x]=1",
    "employeeId=x",
    "userId=x",
    "employeeCode=x",
    "date=x",
    "startDate=x",
    "endDate=x",
    "page=1",
    "limit=1",
    "status=x",
    "classification=x",
    "month=13",
  ]) {
    const result = await request("history?" + query, 400);
    assert.equal(result.message, "Validation failed.");
    assert.equal(result.errors[0].field, query.split("=")[0]);
  }
  assert.equal(employee.mock.callCount(), 0);
});

for (const role of ["EMPLOYEE", "HR_ADMIN", "SUPER_ADMIN"]) {
  test("history limits " + role + " to authenticated employee", async (t) => {
    setup(t, [read], role);
    t.mock.method(Attendance.collection, "find", (filter) => {
      assert.equal(String(filter.employeeId), String(employeeId));
      return { toArray: async () => [] };
    });
    t.mock.method(Holiday.collection, "find", () => ({
      toArray: async () => [],
    }));
    await request("history?employeeId=x", 400);
    const result = await request("history?year=2028&month=02", 200);
    assert.equal(result.message, "Attendance history retrieved successfully.");
    const { year, month, timezone, today, calendar, statistics } = result.data;
    assert.deepEqual(
      [year, month, timezone, today],
      [2028, 2, "Asia/Kolkata", "2026-12-23"],
    );
    assert.equal(calendar.length, 29);
    assert.equal(statistics.totalDays, 29);
    assert.ok(
      calendar.every(
        (entry) => entry.attendance === null && entry.holiday === null,
      ),
    );
  });
}

test("history sanitizes future attendance and database outages", async (t) => {
  setup(t, [read]);
  t.mock.method(Holiday.collection, "find", () => ({
    toArray: async () => [],
  }));
  const find = t.mock.method(Attendance.collection, "find", () => ({
    toArray: async () => [{ date: new Date("2026-12-24") }],
  }));
  assert.equal(
    (await request("history", 500)).message,
    "Internal server error.",
  );
  find.mock.mockImplementation(() => {
    throw Object.assign(new Error("private details"), {
      name: "MongoNetworkError",
    });
  });
  assert.equal(
    (await request("history", 503)).message,
    "Service temporarily unavailable.",
  );
});

test("approved full-day leave returns the documented 409 and read-only daily response", async (t) => {
  setup(t, [read, create]);
  const date = new Date("2026-12-23");
  t.mock.method(Holiday.collection, "findOne", async () => null);
  t.mock.method(Attendance.collection, "findOne", async () => null);
  const insert = t.mock.method(Attendance.collection, "insertOne", assert.fail);
  LeaveRequest.collection.find.mock.mockImplementation(() => ({
    toArray: async () => [
      {
        status: "APPROVED",
        leaveType: "CASUAL",
        startDate: date,
        endDate: date,
        year: 2026,
        durationType: "FULL_DAY",
        totalUnits: 2,
        chargeableDates: [{ date, durationType: "FULL_DAY", units: 2 }],
        policySnapshot: {
          isPaid: true,
          timezone: "Asia/Kolkata",
          unitsPerDay: 2,
          workingDays: [1, 2, 3, 4, 5],
          sandwichPolicy: false,
          maxRequestCalendarDays: 30,
        },
      },
    ],
  }));
  const { data } = await request("today", 200);
  assert.equal(data.leave.coverage, "FULL_DAY");
  assert.equal(data.unavailableReason, "APPROVED_FULL_DAY_LEAVE");
  assert.equal(data.canClockIn, false);
  assert.equal(data.canClockOut, false);
  assert.equal(data.attendance, null);
  assert.equal(Employee.collection.findOneAndUpdate.mock.callCount(), 0);
  const error = await request("clock-in", 409);
  assert.equal(
    error.message,
    "Clock-in is unavailable during approved full-day leave.",
  );
  assert.deepEqual(error.errors, [
    { code: data.unavailableReason, message: error.message },
  ]);
  assert.equal(insert.mock.callCount(), 0);
});
