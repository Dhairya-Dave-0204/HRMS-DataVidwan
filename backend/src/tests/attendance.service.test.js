import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { ATTENDANCE_CONFIG } from "#src/config/attendance";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Holiday } from "#src/modules/holidays/models/holiday.model";
import { Attendance } from "#src/modules/attendance/models/attendance.model";
import {
  getTodayAttendance,
  clockIn,
  clockOut,
} from "#src/modules/attendance/services/attendance.service";

const user = new mongoose.Types.ObjectId().toString();
const employeeId = new mongoose.Types.ObjectId();
const day = "2026-12-23";
const start = Date.parse(day + "T10:00:00+05:30");
const { workingDays, ...policy } = ATTENDANCE_CONFIG;
const conflict = { statusCode: 409 };

function setup(t, now = start) {
  t.mock.method(LeaveRequest.collection, "find", () => ({
    toArray: async () => [],
  }));
  const session = {
    withTransaction: (work) => work(),
    endSession() {},
    inTransaction: () => true,
  };
  t.mock.method(mongoose, "startSession", async () => session);
  t.mock.timers.enable({ apis: ["Date"], now });
  const db = {
    employee: { _id: employeeId, attendanceStartDate: new Date(day) },
    holiday: false,
    rows: new Map(),
    updates: 0,
  };
  t.mock.method(Employee, "findOne", (filter) => {
    assert.deepEqual(filter, { userId: user });
    return {
      select: (fields) => {
        if (fields === "_id leaveCoordinationVersion") {
          return { session: () => ({ lean: async () => db.employee }) };
        }
        assert.equal(fields, "_id attendanceStartDate");
        return { lean: async () => db.employee };
      },
    };
  });
  t.mock.method(Employee, "findOneAndUpdate", () => ({
    select: () => ({
      lean: async () => ({ ...db.employee, leaveCoordinationVersion: 1 }),
    }),
  }));
  t.mock.method(Holiday, "exists", ({ date }) => ({
    session: async () => {
      assert.equal(date.getTime() % 86400000, 0);
      db.holidayDate = date;
      return db.holiday;
    },
  }));
  t.mock.method(Attendance, "findOne", (filter) => {
    assert.deepEqual(filter.employeeId, employeeId);
    const row = db.rows.get(+filter.date);
    return { session: () => ({ lean: async () => row ?? null }) };
  });
  t.mock.method(Attendance, "create", async ([input], options) => {
    assert.equal(options.session, session);
    const doc = new Attendance(input);
    await doc.validate();
    assert.deepEqual(input.employeeId, employeeId);
    if (db.rows.has(+input.date)) {
      throw Object.assign(new Error(), {
        code: 11000,
        keyPattern: { employeeId: 1, date: 1 },
      });
    }
    db.rows.set(+input.date, doc.toObject());
    return [doc];
  });
  t.mock.method(Attendance, "findOneAndUpdate", (filter, update, options) => ({
    lean: async () => {
      db.updates++;
      const row = db.rows.get(+filter.date);
      assert.deepEqual(filter, {
        employeeId,
        date: row.date,
        _id: row._id,
        clockInAt: row.clockInAt,
        clockOutAt: null,
        workingDurationSeconds: null,
        classification: null,
      });
      assert.deepEqual(options, {
        returnDocument: "after",
        runValidators: true,
        session,
      });
      assert.deepEqual(Object.keys(update), ["$set"]);
      assert.deepEqual(Object.keys(update.$set).sort(), [
        "classification",
        "clockOutAt",
        "workingDurationSeconds",
      ]);
      if (row.clockOutAt) return null;
      const next = { ...row, ...update.$set };
      db.rows.set(+filter.date, next);
      return next;
    },
  }));
  return db;
}

test("today is read-only, scoped and exposes only public fields", async (t) => {
  const db = setup(t);
  const { timezone, ...publicPolicy } = policy;
  assert.deepEqual(await getTodayAttendance(user), {
    leave: null,
    date: day,
    timezone,
    dayType: "WORKING_DAY",
    isEligible: true,
    status: "NOT_CLOCKED_IN",
    canClockIn: true,
    canClockOut: false,
    unavailableReason: null,
    attendance: null,
    workReport: {
      requiredForClockOut: false,
      status: "NOT_REQUIRED",
      reportId: null,
      version: null,
      requirementSatisfied: false,
    },
    policy: publicPolicy,
    serverTime: new Date(start).toISOString(),
  });
  assert.equal(db.rows.size, 0);
  assert.equal(db.updates, 0);
  assert.deepEqual(db.holidayDate, new Date(day));
  await assert.rejects(clockOut(user), {
    ...conflict,
    message: "You must clock in before clocking out.",
  });
});

for (const [label, eligibility, holiday, weekend, reason] of [
  ["missing", undefined, false, false, "ATTENDANCE_NOT_CONFIGURED"],
  ["null before holiday", null, true, false, "ATTENDANCE_NOT_CONFIGURED"],
  ["future", "2027-01-01", true, false, "ELIGIBILITY_NOT_STARTED"],
  ["holiday", day, true, false, "HOLIDAY"],
  ["weekly off", day, false, true, "WEEKLY_OFF"],
  ["holiday beats weekly off", day, true, true, "HOLIDAY"],
]) {
  test("restriction: " + label, async (t) => {
    const db = setup(t, start + (weekend ? 3 : 0) * 86400000);
    db.employee.attendanceStartDate = eligibility
      ? new Date(eligibility)
      : eligibility;
    db.holiday = holiday;
    const result = await getTodayAttendance(user);
    assert.equal(result.unavailableReason, reason);
    assert.equal(
      result.dayType,
      holiday ? "HOLIDAY" : weekend ? "WEEKLY_OFF" : "WORKING_DAY",
    );
    assert.equal(result.canClockIn || result.canClockOut, false);
    await assert.rejects(clockIn(user), conflict);
    assert.equal(db.rows.size, 0);
  });
}

test("missing employee, corrupt eligibility and lookup failures stop writes", async (t) => {
  const db = setup(t);
  db.employee.attendanceStartDate = new Date(start);
  await assert.rejects(clockIn(user), { statusCode: 500 });
  db.employee.attendanceStartDate = new Date(day);
  Holiday.exists.mock.mockImplementation(() => ({
    session: async () => {
      throw new Error("unavailable");
    },
  }));
  await assert.rejects(clockIn(user), {
    statusCode: 500,
    message: "Database operation failed.",
  });
  db.employee = null;
  await assert.rejects(getTodayAttendance(user), {
    statusCode: 404,
    message: "Employee not found.",
  });
  assert.equal(db.rows.size, 0);
});

for (const delta of [-1, 0, 899999, 900000, 900001, 960000, 28800000]) {
  test("clock-in offset in milliseconds: " + delta, async (t) => {
    const db = setup(t, start + delta);
    const result = await clockIn(user);
    assert.equal(result.status, "CLOCKED_IN");
    assert.equal(result.canClockOut, true);
    assert.equal(result.canClockIn, false);
    assert.equal(result.unavailableReason, null);
    assert.deepEqual(result.attendance, {
      id: db.rows.get(Date.parse(day))._id.toString(),
      clockInAt: result.serverTime,
      clockOutAt: null,
      classification: null,
      workingDurationSeconds: null,
      isLate: delta > 900000,
    });
    assert.deepEqual(db.rows.get(Date.parse(day)).policySnapshot, policy);
    assert.deepEqual(await getTodayAttendance(user), result);
    await assert.rejects(clockIn(user), conflict);
  });
}

for (const [seconds, outcome] of [
  [0, "INSUFFICIENT_HOURS"],
  [10799, "INSUFFICIENT_HOURS"],
  [10800, "HALF_DAY"],
  [25199, "HALF_DAY"],
  [25200, "PRESENT"],
  [25201, "PRESENT"],
]) {
  test("clock-out after " + seconds + " seconds", async (t) => {
    const db = setup(t);
    await clockIn(user);
    t.mock.timers.tick(seconds * 1000 + (seconds ? 999 : 0));
    const result = await clockOut(user);
    assert.equal(result.attendance.clockOutAt, result.serverTime);
    assert.equal(result.attendance.classification, outcome);
    assert.equal(result.attendance.workingDurationSeconds, seconds);
    assert.equal(result.status, "COMPLETED");
    assert.equal(result.unavailableReason, "ATTENDANCE_COMPLETED");
    assert.equal(result.canClockIn || result.canClockOut, false);
    assert.deepEqual(await getTodayAttendance(user), result);
    await assert.rejects(clockIn(user), conflict);
    await assert.rejects(clockOut(user), conflict);
    assert.equal(db.updates, 1);
  });
}

test("historical policy wins after holiday and eligibility changes", async (t) => {
  const db = setup(t, start + 1800000);
  const initial = await clockIn(user);
  const row = db.rows.get(Date.parse(day));
  row.policySnapshot.fullDayMinimumSeconds = 28800;
  db.employee.attendanceStartDate = null;
  db.holiday = true;
  const state = await getTodayAttendance(user);
  assert.equal(state.isEligible, false);
  assert.equal(state.dayType, "HOLIDAY");
  assert.equal(state.canClockOut, true);
  assert.equal(state.unavailableReason, null);
  t.mock.timers.tick(25200000);
  const result = await clockOut(user);
  assert.equal(result.policy.fullDayMinimumSeconds, 28800);
  assert.equal(result.attendance.classification, "HALF_DAY");
  assert.equal(result.attendance.isLate, true);
  assert.equal(result.attendance.clockInAt, initial.attendance.clockInAt);
});

test("invalid candidate and negative time never issue an update", async (t) => {
  const db = setup(t);
  await clockIn(user);
  const row = db.rows.get(Date.parse(day));
  row.isLate = true;
  await assert.rejects(clockOut(user), conflict);
  row.isLate = false;
  row.clockInAt = new Date(start + 1);
  await assert.rejects(clockOut(user), conflict);
  assert.equal(db.updates, 0);
});

test("midnight isolates the previous incomplete attendance", async (t) => {
  const db = setup(t, Date.parse("2026-12-31T18:29:59.999Z"));
  assert.equal((await clockIn(user)).date, "2026-12-31");
  t.mock.timers.tick(1);
  const today = await getTodayAttendance(user);
  assert.equal(today.date, "2027-01-01");
  assert.equal(today.attendance, null);
  await assert.rejects(clockOut(user), conflict);
  await clockIn(user);
  assert.equal(db.rows.size, 2);
  assert.equal(db.rows.get(Date.parse("2026-12-31")).clockOutAt, null);
});

test("simulated competing requests produce one winner and one conflict", async (t) => {
  const db = setup(t);
  for (const action of [clockIn, clockOut]) {
    const results = await Promise.allSettled([action(user), action(user)]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      results.find((r) => r.status === "rejected").reason.statusCode,
      409,
    );
    assert.equal(db.rows.size, 1);
  }
  assert.equal(db.updates, 2);
});

test("unrelated insert conflicts and write failures are not attendance conflicts", async (t) => {
  setup(t);
  Attendance.create.mock.mockImplementation(async () => {
    throw Object.assign(new Error(), { code: 11000, keyPattern: { _id: 1 } });
  });
  await assert.rejects(clockIn(user), { statusCode: 500 });
  Attendance.create.mock.mockImplementation(async () => {
    throw new Error("write failed");
  });
  await assert.rejects(clockIn(user), {
    statusCode: 500,
    message: "Database operation failed.",
  });
});

test("an operation captured before midnight keeps its original date through database delays", async (t) => {
  const before = "2026-12-31T18:29:59.999Z";
  const db = setup(t, Date.parse(before));
  Holiday.exists.mock.mockImplementation(() => ({
    session: async () => {
      t.mock.timers.tick(2);
      return false;
    },
  }));
  const result = await clockIn(user);
  assert.equal(result.date, "2026-12-31");
  assert.equal(result.serverTime, before);
  assert.equal(result.attendance.clockInAt, before);
  assert.ok(db.rows.has(Date.parse(result.date)));
});

test("clock-out failures do not trigger a replacement write", async (t) => {
  const db = setup(t);
  await clockIn(user);
  Attendance.findOneAndUpdate.mock.mockImplementation(() => ({
    lean: async () => {
      throw new Error("database unavailable");
    },
  }));
  await assert.rejects(clockOut(user), {
    statusCode: 500,
    message: "Database operation failed.",
  });
  assert.equal(Attendance.findOneAndUpdate.mock.callCount(), 1);
  assert.equal(db.rows.get(Date.parse(day)).clockOutAt, null);
});

test("serialization preserves finalized historical results and late arrival", async (t) => {
  const db = setup(t, start + 1800000);
  await clockIn(user);
  const row = db.rows.get(Date.parse(day));
  row.policySnapshot.fullDayMinimumSeconds = 21600;
  t.mock.timers.tick(21600000);
  const completed = await clockOut(user);
  assert.equal(completed.attendance.isLate, true);
  assert.equal(completed.attendance.classification, "PRESENT");
  db.employee.attendanceStartDate = new Date("2027-01-01");
  db.holiday = true;
  const result = await getTodayAttendance(user);
  assert.deepEqual(result.attendance, completed.attendance);
  assert.equal(result.policy.fullDayMinimumSeconds, 21600);
  assert.equal(result.unavailableReason, "ATTENDANCE_COMPLETED");
  assert.equal(result.isEligible, false);
  await assert.rejects(clockIn(user), {
    ...conflict,
    message: "Today's attendance has already been completed.",
  });
});
