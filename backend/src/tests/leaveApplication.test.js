import test from "node:test";
import assert from "node:assert/strict";
import { fixture, id, now, payload } from "./leaveFixture.js";
import { parseApplication } from "#src/modules/leaves/validators/leave.validator";
import { previewLeave, submitLeave } from "#src/modules/leaves/services/leave.service";

const preview = (db, patch = {}) => previewLeave(db.userId, parseApplication({ ...payload, ...patch }), now);
const apply = (db, patch = {}) => submitLeave(db.userId, parseApplication({ ...payload, ...patch }), now);
const codes = (result) => result.conflicts.map((item) => item.code);
const conflict = (code) => (err) => err.statusCode === 409 && err.errors.some((item) => item.code === code);

function existing(db, patch = {}) {
  return {
    _id: id(), employeeId: db.employeeId, leaveType: "SICK", reason: "private",
    status: "PENDING", startDate: new Date(payload.startDate), endDate: new Date(payload.endDate),
    chargeableDates: [{ date: new Date(payload.startDate), durationType: "FIRST_HALF" }], ...patch,
  };
}

test("preview uses requested year and custom allocation with no writes", async (t) => {
  const db = fixture(t);
  const result = await preview(db);
  assert.equal(result.year, 2027);
  assert.equal(result.canApply, true);
  assert.equal(result.calendarDays, 3);
  assert.equal(result.chargeableDays, 3);
  assert.equal(result.serverTime, now.toISOString());
  assert.deepEqual(result.balance, {
    allocatedDays: 8, reservedDays: 1, consumedDays: 2, availableDays: 5, availableAfterSubmissionDays: 2,
  });
  assert.deepEqual(db.calls, ["Employee.findOne", "Holiday.find", "LeaveRequest.find",
    "Attendance.find", "LeaveBalance.findOne"]);
  assert.equal(db.attempts, 0);
  assert.doesNotMatch(JSON.stringify(result), /reason|employeeId|Units|policySnapshot|Coordination/);
});

test("direct paid submission validates and persists the snapshot and reservation", async (t) => {
  const db = fixture(t);
  db.balance.allocatedUnits = 12;
  const result = await apply(db);
  assert.deepEqual(db.calls, ["Employee.findOne", "Employee.findOneAndUpdate", "Holiday.find",
    "LeaveRequest.find", "Attendance.find", "LeaveBalance.findOne",
    "LeaveBalance.findOneAndUpdate", "LeaveRequest.insertOne"]);
  assert.equal(db.employee.leaveCoordinationVersion, 4);
  assert.equal(db.ended, 1);
  const [row] = db.requests;
  assert.equal(row.status, "PENDING");
  assert.equal(row.totalUnits, 6);
  assert.equal(row.reason, payload.reason.trim());
  assert.ok(db.employeeId.equals(row.employeeId));
  assert.deepEqual(row.chargeableDates.map((entry) => entry.units), [2, 2, 2]);
  assert.deepEqual(row.policySnapshot, {
    timezone: "Asia/Kolkata", workingDays: [1, 2, 3, 4, 5], unitsPerDay: 2, isPaid: true,
    sandwichPolicy: false, maxRequestCalendarDays: 30,
  });
  for (const key of ["reviewedAt", "reviewedBy", "reviewRemarks", "cancelledAt", "cancelledBy"]) {
    assert.equal(row[key], null);
  }
  assert.deepEqual(result.balance, {
    year: 2027, leaveType: "CASUAL", allocatedDays: 6, reservedDays: 4, consumedDays: 2, availableDays: 0,
  });
  assert.equal(result.request.id, String(row._id));
  assert.equal(result.request.createdAt, row.createdAt.toISOString());
  assert.equal(result.request.updatedAt, row.updatedAt.toISOString());
  assert.doesNotMatch(JSON.stringify(result), /__v|employeeId|Units|policySnapshot|Coordination/);
});

test("unpaid still coordinates a legacy employee, creates a request and skips balances", async (t) => {
  const db = fixture(t);
  delete db.employee.leaveCoordinationVersion;
  const patch = { leaveType: "UNPAID" };
  assert.equal((await preview(db, patch)).balance, null);
  assert.equal((await apply(db, patch)).balance, null);
  assert.equal(db.employee.leaveCoordinationVersion, 1);
  assert.equal(db.requests[0].policySnapshot.isPaid, false);
  await assert.rejects(apply(db, patch), conflict("OVERLAPPING_LEAVE"));
  assert.ok(!db.calls.some((name) => name.startsWith("LeaveBalance")));
});

test("ownership, eligibility, malformed date and unbounded ranges fail before calendar reads", async (t) => {
  const db = fixture(t);
  db.employee.attendanceStartDate = now;
  for (const value of [null, undefined, new Date("2027-01-05")]) {
    db.employee.leaveStartDate = value;
    const code = value ? "LEAVE_ELIGIBILITY_NOT_STARTED" : "LEAVE_NOT_CONFIGURED";
    assert.deepEqual(codes(await preview(db)), [code]);
    await assert.rejects(apply(db), conflict(code));
  }
  db.employee.leaveStartDate = now;
  await assert.rejects(preview(db), { statusCode: 500 });
  await assert.rejects(apply(db), { statusCode: 500 });
  db.employee.leaveStartDate = new Date("2026-01-01");
  const result = await preview(db, { endDate: "9999-12-31" });
  assert.equal(result.chargeableDays, null);
  assert.deepEqual(result.chargeableDates, []);
  assert.ok(codes(result).includes("REQUEST_DURATION_EXCEEDED"));
  db.employee = null;
  await assert.rejects(preview(db), { statusCode: 404 });
  await assert.rejects(apply(db), { statusCode: 404 });
  assert.ok(db.calls.every((name) => name.startsWith("Employee.")));
});

test("ordered slot conflicts across types, multiple conflicts and no reason leakage", async (t) => {
  const db = fixture(t);
  db.requests.push(existing(db, { status: "APPROVED", _id: "b",
    year: 2027, endDate: new Date(payload.startDate), durationType: "FIRST_HALF", totalUnits: 1,
    policySnapshot: { timezone: "Asia/Kolkata", workingDays: [1,2,3,4,5], unitsPerDay: 2,
      maxRequestCalendarDays: 30, sandwichPolicy: false, isPaid: true },
    chargeableDates: [{ date: new Date(payload.startDate), durationType: "FIRST_HALF", units: 1 }] }), existing(db, { _id: "a" }));
  db.attendance.push({ employeeId: db.employeeId, date: new Date(payload.startDate) });
  db.balance = null;
  const result = await preview(db);
  assert.deepEqual(codes(result), ["OVERLAPPING_LEAVE", "OVERLAPPING_LEAVE", "ATTENDANCE_EXISTS", "BALANCE_NOT_PROVISIONED"]);
  assert.deepEqual(result.conflicts.slice(0, 2).map((c) => c.requestId), ["a", "b"]);
  assert.doesNotMatch(JSON.stringify(result), /private|Personal commitments/);
  await assert.rejects(apply(db), conflict("ATTENDANCE_EXISTS"));
  assert.equal(db.employee.leaveCoordinationVersion, 3);
});

test("inactive, adjacent, other employees and excluded intersecting slots are ignored", async (t) => {
  const db = fixture(t);
  db.requests.push(existing(db, { status: "REJECTED" }), existing(db, { status: "CANCELLED" }),
    existing(db, { employeeId: id() }), existing(db, { endDate: new Date("2027-01-03") }), existing(db));
  db.holidays.push({ _id: id(), date: new Date(payload.startDate), name: "Holiday", type: "NATIONAL" });
  db.attendance.push({ employeeId: db.employeeId, date: new Date(payload.startDate) },
    { employeeId: id(), date: new Date(payload.endDate) });
  const result = await preview(db);
  assert.ok(result.canApply);
  assert.equal(result.excludedDays[0].holiday.name, "Holiday");
  assert.equal((await apply(db)).request.totalDays, 2);
});

test("full days conflict with any actual attendance, opposite half can still be submitted", async (t) => {
  const db = fixture(t);
  for (const classification of [null, "PRESENT", "INCOMPLETE"]) {
    db.attendance = [{ employeeId: db.employeeId, date: new Date(payload.startDate), classification }];
    assert.deepEqual(codes(await preview(db)), ["ATTENDANCE_EXISTS"]);
    await assert.rejects(apply(db, { leaveType: "UNPAID" }), conflict("ATTENDANCE_EXISTS"));
  }
  db.requests.push(existing(db));
  const patch = { durationType: "SECOND_HALF", endDate: payload.startDate };
  await assert.rejects(apply(db, patch), conflict("HALF_DAY_ATTENDANCE_REVIEW_REQUIRED"));
  db.attendance = [];
  assert.equal((await preview(db, patch)).chargeableDays, 0.5);
  assert.equal((await apply(db, patch)).request.totalDays, 0.5);
  assert.equal(db.balance.reservedUnits, 3);
});

for (const [code, change] of Object.entries({
  BALANCE_NOT_PROVISIONED: (db) => { db.balance = null; },
  INSUFFICIENT_BALANCE: (db) => { db.balance.reservedUnits = 10; },
  OVERLAPPING_LEAVE: (db) => db.requests.push(existing(db)),
  NO_CHARGEABLE_DATES: (db) => {
    db.holidays = [4, 5, 6].map((day) => ({ _id: id(), date: new Date(Date.UTC(2027, 0, day)) }));
  },
})) {
  test("submission rechecks a successful preview for " + code, async (t) => {
    const db = fixture(t);
    assert.ok((await preview(db)).canApply);
    change(db);
    await assert.rejects(apply(db), conflict(code));
    const result = await preview(db);
    assert.equal(result.canApply, false);
    assert.deepEqual(codes(result), [code]);
    if (code === "INSUFFICIENT_BALANCE") assert.equal(result.balance.availableAfterSubmissionDays, null);
    if (code === "NO_CHARGEABLE_DATES") assert.equal(result.chargeableDays, 0);
    assert.equal(db.attempts, 1);
    assert.equal(db.ended, 1);
    assert.equal(db.employee.leaveCoordinationVersion, 3);
  });
}

test("invalid stored versions and counters are integrity failures", async (t) => {
  const db = fixture(t);
  for (const value of [null, -1, 0.5, "0", Number.MAX_SAFE_INTEGER, 2 ** 53]) {
    db.employee.leaveCoordinationVersion = value;
    await assert.rejects(apply(db), { statusCode: 500 });
  }
  db.employee.leaveCoordinationVersion = 0;
  for (const value of [-1, 0.5, 15, 2 ** 53]) {
    db.balance.consumedUnits = value;
    await assert.rejects(preview(db), { statusCode: 500 });
    await assert.rejects(apply(db), { statusCode: 500 });
  }
  assert.equal(db.requests.length, 0);
});

for (const flag of ["failCoordination", "failReserve", "corrupt", "failSave", "beforeCommit", "unsupported"]) {
  test("mock rollback and cleanup on " + flag, async (t) => {
    const db = fixture(t);
    db[flag] = new Error("private");
    await assert.rejects(apply(db), { statusCode: flag === "unsupported" ? 503 : 500 });
    assert.equal(db.requests.length, 0);
    assert.equal(db.balance.reservedUnits, 2);
    assert.equal(db.employee.leaveCoordinationVersion, 3);
    assert.equal(db.ended, 1);
  });
}

test("driver callback retry rechecks new conflicts and discards first draft", async (t) => {
  const db = fixture(t);
  db.retry = () => db.requests.push(existing(db));
  await assert.rejects(apply(db), conflict("OVERLAPPING_LEAVE"));
  assert.equal(db.attempts, 2);
  assert.equal(db.requests.length, 1);
  assert.equal(db.balance.reservedUnits, 2);
  assert.equal(db.employee.leaveCoordinationVersion, 3);
});

test("ambiguous commit is not replayed by the service", async (t) => {
  const db = fixture(t);
  db.beforeCommit = { hasErrorLabel: (label) => label === "UnknownTransactionCommitResult" };
  await assert.rejects(apply(db), { statusCode: 503 });
  assert.equal(db.attempts, 1);
  assert.equal(db.ended, 1);
});
