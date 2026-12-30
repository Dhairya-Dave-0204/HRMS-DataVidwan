import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { fixture, id, payload } from "./leaveFixture.js";
import { PERMISSIONS as p } from "#src/constants/permissions";
import { Session } from "#src/modules/auth/models/session.model";
import { User } from "#src/modules/users/models/user.model";
import { Role } from "#src/modules/roles/models/role.model";
import {
  approveLeaveRequest,
  rejectLeaveRequest,
} from "#src/modules/leaves/services/leaveLifecycle.service";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused";
const { default: app } = await import("#src/app");
const { generateAccessToken } =
  await import("#src/modules/auth/utils/accessToken");
let server;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
});
after(() => server.close());

const day = payload.startDate;
const first = "FIRST_HALF",
  second = "SECOND_HALF",
  full = "FULL_DAY";
const hours = 3600000;
const origin = Date.parse(day + "T10:00:00+05:30");

function setup(t) {
  t.mock.timers.enable({ apis: ["Date"], now: origin });
  const db = fixture(t);
  db.review = true;
  db.employee.attendanceStartDate = new Date(day);
  Object.assign(db.balance, {
    allocatedUnits: 20,
    reservedUnits: 0,
    consumedUnits: 0,
  });
  const reviewerUserId = id(),
    sessionId = id(),
    roleId = id();
  const { userId } = db;
  const permissions = [
    p.LEAVE_READ_OWN,
    p.LEAVE_CREATE_OWN,
    p.LEAVE_CANCEL_OWN,
    p.ATTENDANCE_READ_OWN,
    p.ATTENDANCE_CREATE_OWN,
  ];
  db.mock(User, "findOne", async (filter) => {
    if (userId.equals(filter._id))
      return { _id: userId, roles: [roleId], status: "ACTIVE" };
    assert.ok(reviewerUserId.equals(filter._id));
    assert.equal(filter.status, "ACTIVE");
    return { _id: reviewerUserId };
  });
  db.mock(Session, "findOne", async () => ({ _id: sessionId, userId }));
  db.mock(Role, "find", () => ({
    toArray: async () => [{ _id: roleId, name: "EMPLOYEE", permissions }],
  }));

  async function http(path, method = "GET", body, expected = 200) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/v1/" + path,
      {
        method,
        body: JSON.stringify(body),
        headers: {
          authorization: "Bearer " + generateAccessToken({ userId, sessionId }),
          "content-type": "application/json",
        },
      },
    );
    const result = await response.json();
    assert.equal(response.status, expected, path + " " + result.message);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(result.success, expected < 400);
    assert.equal(result.statusCode, expected);
    if (path.startsWith("attendance")) {
      assert.doesNotMatch(
        JSON.stringify(result),
        /Personal commitments|reviewedBy|reviewRemarks|employeeId|requestId|policySnapshot|Units|CoordinationVersion|__v|_id/,
      );
    }
    return expected < 400 ? result.data : result.errors;
  }

  function reconcile() {
    const sum = (status) =>
      db.requests
        .filter((r) => r.status === status && r.policySnapshot.isPaid)
        .reduce((n, r) => n + r.totalUnits, 0);
    const { allocatedUnits, reservedUnits, consumedUnits } = db.balance;
    assert.equal(allocatedUnits, 20);
    assert.equal(reservedUnits, sum("PENDING"));
    assert.equal(consumedUnits, sum("APPROVED"));
    assert.ok(
      [
        reservedUnits,
        consumedUnits,
        allocatedUnits - reservedUnits - consumedUnits,
      ].every((n) => Number.isSafeInteger(n) && n >= 0),
    );
  }

  async function apply(durationType, leaveType = "CASUAL", date = day) {
    db.consume = false;
    const body = {
      ...payload,
      leaveType,
      durationType,
      startDate: date,
      endDate: date,
    };
    const preview = await http("leaves/preview", "POST", body);
    assert.ok(preview.canApply);
    const result = await http("leaves", "POST", body, 201);
    assert.equal(result.request.totalDays, preview.chargeableDays);
    assert.equal(result.request.status, "PENDING");
    assert.equal(
      result.balance?.availableDays ?? null,
      preview.balance?.availableAfterSubmissionDays ?? null,
    );
    reconcile();
    return result.request.id;
  }

  async function decide(requestId, action = "approve") {
    db.consume = action === "approve";
    const input = {
      requestId,
      reviewerUserId,
      reviewRemarks: "Fixture review",
    };
    const result =
      action === "cancel"
        ? await http("leaves/" + requestId + "/cancel", "PATCH", {})
        : await (db.consume ? approveLeaveRequest : rejectLeaveRequest)(input);
    assert.equal(
      result.request.status,
      { approve: "APPROVED", reject: "REJECTED", cancel: "CANCELLED" }[action],
    );
    assert.equal(result.balance === null, !result.request.isPaid);
    reconcile();
    return result;
  }
  return { db, http, apply, decide, reconcile };
}

// Only the storage boundary is simulated. No fixture is inserted as APPROVED.
for (const [name, slots, paid, unpaid, reserved] of [
  ["A", [[full]], 1, 0, 0],
  ["B", [[first]], 0.5, 0, 0],
  ["C", [[second]], 0.5, 0, 0],
  ["D", [[second], [first]], 1, 0, 0],
  ["E", [[second, "UNPAID"], [first]], 0.5, 0.5, 0],
  ["F", [[first], [second, "CASUAL", true]], 0.5, 0, 1],
  ["F reverse", [[second], [first, "CASUAL", true]], 0.5, 0, 1],
  ["G", [[first]], 0.5, 0, 0],
]) {
  test("mock authenticated lifecycle fixture " + name, async (t) => {
    const { db, http, apply, decide, reconcile } = setup(t);
    for (const [slot, type, pending] of slots) {
      const requestId = await apply(slot, type);
      if (!pending) await decide(requestId);
    }
    const blocked = paid + unpaid === 1;
    const today = await http("attendance/today");
    assert.equal(today.status, "NOT_CLOCKED_IN");
    assert.equal(today.canClockIn, !blocked);
    assert.equal(today.canClockOut, false);
    assert.equal(
      today.unavailableReason,
      blocked ? "APPROVED_FULL_DAY_LEAVE" : null,
    );
    assert.equal(today.leave.approvedDays, paid + unpaid);
    assert.equal(today.leave.coverage, blocked ? full : "HALF_DAY");
    assert.deepEqual(
      today.leave.segments.map((s) => s.durationType),
      slots
        .filter(([, , pending]) => !pending)
        .map(([slot]) => slot)
        .sort(),
    );
    const { calendar, statistics } = await http("attendance/history");
    const entry = calendar.find((r) => r.date === day);
    assert.deepEqual(entry.leave, today.leave);
    assert.equal(entry.classification, blocked ? "ON_LEAVE" : "PENDING");
    assert.equal(entry.attendance, null);
    assert.equal(statistics.approvedLeaveDays, paid + unpaid);
    assert.equal(statistics.paidLeaveDays, paid);
    assert.equal(statistics.unpaidLeaveDays, unpaid);
    assert.equal(statistics.onLeaveDays, Number(blocked));
    if (blocked) {
      const errors = await http("attendance/clock-in", "POST", {}, 409);
      assert.equal(errors[0].code, "APPROVED_FULL_DAY_LEAVE");
      assert.equal(db.attendance.length, 0);
    } else {
      const open = await http("attendance/clock-in", "POST", {}, 201);
      t.mock.timers.tick((name === "G" ? 7 : 3) * hours);
      const closed = await http("attendance/clock-out", "POST", {});
      assert.equal(open.attendance.id, closed.attendance.id);
      assert.equal(
        closed.attendance.classification,
        name === "G" ? "PRESENT" : "HALF_DAY",
      );
      assert.deepEqual(closed.leave, today.leave);
    }
    assert.equal(db.requests.length, slots.length);
    assert.equal(db.balance.consumedUnits, paid * 2);
    assert.equal(db.balance.reservedUnits, reserved);
    reconcile();
  });
}

test("H: future, today and past half, month reconciliation and independent releases", async (t) => {
  const { db, apply, decide, http } = setup(t);
  const next = new Date(+new Date(day) + 86400000).toISOString().slice(0, 10);
  const held = await apply(first, "CASUAL", next);
  assert.equal(db.balance.reservedUnits, 1);
  assert.equal((await decide(held)).balance.availableDays, 9.5);
  const a = await apply(first),
    b = await apply(second);
  assert.equal(db.balance.reservedUnits, 2);
  assert.equal((await decide(a, "cancel")).balance.availableDays, 9);
  assert.equal((await decide(b, "reject")).balance.availableDays, 9.5);
  for (const [offset, status] of [
    [0, "PENDING"],
    [1, "PENDING"],
    [2, "ABSENT"],
  ]) {
    t.mock.timers.setTime(origin + offset * 86400000);
    const { calendar, statistics } = await http("attendance/history");
    const entry = calendar.find((r) => r.date === next);
    assert.equal(entry.classification, status);
    assert.equal(entry.leave.approvedDays, 0.5);
    assert.equal(statistics.uncoveredAbsenceDays, [0, 1, 1.5][offset]);
    assert.equal(statistics.onLeaveDays, 0);
    assert.equal(statistics.approvedLeaveDays, 0.5);
    const counts = [
      "presentDays",
      "halfDays",
      "absentDays",
      "insufficientHoursDays",
      "incompleteDays",
      "activeDays",
      "holidays",
      "weeklyOffs",
      "pendingWorkingDays",
      "notEligibleDays",
      "onLeaveDays",
    ];
    assert.equal(
      counts.reduce((n, key) => n + statistics[key], 0),
      calendar.length,
    );
  }
});

for (const closing of [false, true]) {
  test(
    "mock abort after attendance " + (closing ? "completion" : "creation"),
    async (t) => {
      const { db, http } = setup(t);
      if (closing) await http("attendance/clock-in", "POST", {}, 201);
      const before = JSON.stringify([db.employee, db.attendance, db.balance]);
      db.beforeCommit = new Error("injected before commit");
      await http(
        closing ? "attendance/clock-out" : "attendance/clock-in",
        "POST",
        {},
        500,
      );
      assert.equal(
        JSON.stringify([db.employee, db.attendance, db.balance]),
        before,
      );
      assert.equal(db.attempts, db.ended);
    },
  );
}
