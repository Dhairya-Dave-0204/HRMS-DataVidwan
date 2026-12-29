import test from "node:test";
import assert from "node:assert/strict";
import { fixture, id, payload } from "./leaveFixture.js";
import { User } from "#src/modules/users/models/user.model";
import { LEAVE_CONFIG } from "#src/config/leave";
import {
  coverageForDay,
  coverageRange,
} from "#src/modules/leaves/services/leaveCoverage.service";
import { approveLeaveRequest } from "#src/modules/leaves/services/leaveLifecycle.service";
import {
  submitLeave,
  previewLeave,
} from "#src/modules/leaves/services/leave.service";
import { parseApplication } from "#src/modules/leaves/validators/leave.validator";
import {
  clockIn,
  clockOut,
  getTodayAttendance,
  getAttendanceHistory,
} from "#src/modules/attendance/services/attendance.service";
import {
  buildMonthlyCalendar,
  calculateMonthlyStatistics,
} from "#src/modules/attendance/utils/attendanceHistory.utils";

const start = Date.parse("2027-01-04T04:30:00Z");
const date = new Date(payload.startDate);
const full = "FULL_DAY",
  first = "FIRST_HALF",
  second = "SECOND_HALF";
const blocked = "APPROVED_FULL_DAY_LEAVE";
const review = "HALF_DAY_ATTENDANCE_REVIEW_REQUIRED";
const conflict = (code) => (e) =>
  e.statusCode === 409 && e.errors.some((detail) => detail.code === code);

function setup(t) {
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const db = fixture(t);
  db.employee.attendanceStartDate = date;
  db.review = true;
  const reviewerUserId = id();
  db.mock(User, "findOne", async () => ({ _id: reviewerUserId }));
  db.approve = (requestId) => {
    db.consume = true;
    return approveLeaveRequest({ requestId, reviewerUserId });
  };
  db.leave = (
    durationType = full,
    isPaid = true,
    status = "APPROVED",
    day = date,
  ) => {
    const units = durationType === full ? 2 : 1;
    const row = {
      _id: id(),
      employeeId: db.employeeId,
      year: day.getUTCFullYear(),
      status,
      startDate: day,
      endDate: day,
      leaveType: isPaid ? "CASUAL" : "UNPAID",
      durationType,
      totalUnits: units,
      reason: "private",
      reviewRemarks: "private",
      policySnapshot: { ...LEAVE_CONFIG, isPaid },
      chargeableDates: [{ date: day, durationType, units }],
    };
    db.requests.push(row);
    return row;
  };
  return db;
}

const application = (durationType) =>
  parseApplication({
    ...payload,
    durationType,
    endDate: payload.startDate,
  });

for (const [slot, paid] of [
  [full, true],
  [full, false],
  [first, false],
  [second, true],
]) {
  test("today and clock-in for " + slot + " paid=" + paid, async (t) => {
    const db = setup(t);
    const row = db.leave(slot, paid);
    const today = await getTodayAttendance(db.userId);
    const days = slot === full ? 1 : 0.5;
    assert.deepEqual(today.leave, {
      coverage: slot === full ? full : "HALF_DAY",
      approvedDays: days,
      paidDays: paid ? days : 0,
      unpaidDays: paid ? 0 : days,
      segments: [
        { leaveType: row.leaveType, durationType: slot, days, isPaid: paid },
      ],
    });
    assert.equal(today.status, "NOT_CLOCKED_IN");
    assert.equal(today.unavailableReason, slot === full ? blocked : null);
    assert.equal(today.canClockIn, slot !== full);
    assert.equal(db.attempts, 0);
    db.calls.length = 0;
    if (slot === full) {
      await assert.rejects(clockIn(db.userId), conflict(blocked));
      assert.equal(db.attendance.length, 0);
      assert.equal(db.employee.leaveCoordinationVersion, 3);
    } else {
      assert.deepEqual((await clockIn(db.userId)).leave, today.leave);
      assert.equal(db.attendance.length, 1);
    }
    assert.deepEqual(db.calls.slice(0, 5), [
      "Employee.findOne",
      "Employee.findOneAndUpdate",
      "Attendance.findOne",
      "Holiday.findOne",
      "LeaveRequest.find",
    ]);
    assert.equal(db.ended, 1);
  });
}

for (const status of ["PENDING", "REJECTED", "CANCELLED"]) {
  test(
    status + " and another employee's approval never block clock-in",
    async (t) => {
      const db = setup(t);
      db.leave(full, true, status);
      db.leave().employeeId = id();
      assert.equal((await clockIn(db.userId)).leave, null);
    },
  );
}

test("opposite halves ordered by slot, private fields excluded, bounded monthly reads", async (t) => {
  const db = setup(t);
  db.leave(second, false);
  const other = db.leave(first, true, "PENDING");
  assert.equal((await getTodayAttendance(db.userId)).leave.approvedDays, 0.5);
  other.status = "APPROVED";
  db.calls.length = 0;
  const { calendar, statistics } = await getAttendanceHistory(db.userId);
  assert.deepEqual(db.calls.sort(), [
    "Attendance.find",
    "Employee.findOne",
    "Holiday.find",
    "LeaveRequest.find",
  ]);
  const entry = calendar[3];
  assert.equal(entry.classification, "ON_LEAVE");
  assert.equal(entry.attendance, null);
  assert.deepEqual(
    entry.leave.segments.map((s) => s.durationType),
    [first, second],
  );
  assert.equal(statistics.onLeaveDays, 1);
  assert.equal(statistics.approvedLeaveDays, 1);
  assert.equal(statistics.paidLeaveDays, 0.5);
  assert.equal(statistics.unpaidLeaveDays, 0.5);
  assert.doesNotMatch(
    JSON.stringify(calendar),
    /private|employeeId|review|policySnapshot|_id|Units/,
  );
  await assert.rejects(clockIn(db.userId), conflict(blocked));
});

for (const [label, corrupt] of Object.entries({
  duplicate: (db) => db.leave(first),
  overlap: (db) => db.leave(full),
  units: (_, row) => row.chargeableDates[0].units++,
  total: (_, row) => row.totalUnits++,
  date: (_, row) => (row.chargeableDates[0].date = new Date("2027-01-05")),
  snapshot: (_, row) => delete row.policySnapshot.isPaid,
  empty: (_, row) => (row.chargeableDates = []),
})) {
  test("invalid coverage fails closed for " + label, async (t) => {
    const db = setup(t);
    corrupt(db, db.leave(first));
    await assert.rejects(clockIn(db.userId), { statusCode: 500 });
    assert.equal(db.attendance.length, 0);
    assert.equal(db.employee.leaveCoordinationVersion, 3);
  });
}

test("bounded cross-month stored dates, leap day, exclusions and snapshot paid flag", async (t) => {
  const db = setup(t);
  const row = db.leave(full, true, "APPROVED", new Date("2028-02-28"));
  row.endDate = new Date("2028-03-01");
  row.totalUnits = 4;
  row.chargeableDates.push({ ...row.chargeableDates[0], date: row.endDate });
  row.policySnapshot.isPaid = false;
  const feb = await coverageRange(
    db.employeeId,
    new Date("2028-02-01"),
    row.endDate,
  );
  assert.deepEqual([...feb.keys()], ["2028-02-28"]);
  assert.equal(feb.get("2028-02-28").unpaidDays, 1);
  assert.equal(
    await coverageForDay(db.employeeId, new Date("2028-02-29")),
    null,
  );
  assert.equal(
    (await coverageForDay(db.employeeId, row.endDate)).approvedDays,
    1,
  );
  await assert.rejects(coverageRange(db.employeeId, date, row.endDate), {
    statusCode: 500,
  });
});

for (const [classification, hours, allowed] of [
  ["active", null, false],
  ["PRESENT", 7, false],
  ["HALF_DAY", 3, true],
  ["INSUFFICIENT_HOURS", 1, true],
  ["INCOMPLETE", null, false],
]) {
  test(
    "half-day compatibility across preview, submit and approval for " +
      classification,
    async (t) => {
      const db = setup(t);
      const pending = await submitLeave(db.userId, application(first));
      await clockIn(db.userId);
      if (hours) {
        t.mock.timers.tick(hours * 3600000);
        assert.equal(
          (await clockOut(db.userId)).attendance.classification,
          classification,
        );
      }
      const preview = await previewLeave(db.userId, application(second));
      assert.equal(preview.canApply, allowed);
      if (classification === "INCOMPLETE") t.mock.timers.tick(86400000);
      if (!allowed) {
        assert.equal(preview.conflicts[0].code, review);
        if (classification !== "INCOMPLETE") {
          await assert.rejects(
            submitLeave(db.userId, application(second)),
            conflict(review),
          );
        }
        await assert.rejects(db.approve(pending.request.id), conflict(review));
        assert.equal(db.requests[0].status, "PENDING");
        assert.equal(db.balance.reservedUnits, 3);
        assert.equal(db.balance.consumedUnits, 4);
        return;
      }
      const other = await submitLeave(db.userId, application(second));
      await db.approve(pending.request.id);
      await assert.rejects(db.approve(other.request.id), conflict(review));
      assert.equal(db.requests[1].status, "PENDING");
      assert.equal(db.balance.reservedUnits, 3);
      assert.equal(db.balance.consumedUnits, 5);
    },
  );
}

test("approved opposite half blocks preview and submission with short completed attendance", async (t) => {
  const db = setup(t);
  db.leave(first);
  await clockIn(db.userId);
  t.mock.timers.tick(3600000);
  await clockOut(db.userId);
  assert.equal(
    (await previewLeave(db.userId, application(second))).conflicts[0].code,
    review,
  );
  await assert.rejects(
    submitLeave(db.userId, application(second)),
    conflict(review),
  );
});

test("full work after approved half preserves entitlement, actual time and classification", async (t) => {
  const db = setup(t);
  const pending = await submitLeave(db.userId, application(first));
  await db.approve(pending.request.id);
  const initial = db.balance.consumedUnits;
  await clockIn(db.userId);
  t.mock.timers.tick(25200000);
  const result = await clockOut(db.userId);
  assert.equal(result.attendance.classification, "PRESENT");
  assert.equal(result.leave.approvedDays, 0.5);
  assert.equal(db.balance.consumedUnits, initial);
  assert.equal(db.requests[0].status, "APPROVED");
  t.mock.timers.tick(86400000);
  const { calendar, statistics } = await getAttendanceHistory(db.userId);
  assert.equal(calendar[3].classification, "PRESENT");
  assert.equal(statistics.uncoveredAbsenceDays, 0);
  assert.equal(statistics.totalWorkingDurationSeconds, 25200);
  assert.equal(statistics.paidLeaveDays, 0.5);
});

test("actual session remains closable after full coverage, holiday and eligibility changes", async (t) => {
  const db = setup(t);
  await clockIn(db.userId);
  db.leave();
  db.employee.attendanceStartDate = null;
  db.holidays.push({ date, name: "Changed" });
  assert.equal((await getTodayAttendance(db.userId)).canClockOut, true);
  t.mock.timers.tick(10800000);
  assert.equal(
    (await clockOut(db.userId)).attendance.classification,
    "HALF_DAY",
  );
  assert.equal(
    (await getTodayAttendance(db.userId)).unavailableReason,
    "ATTENDANCE_COMPLETED",
  );
  const { calendar, statistics } = await getAttendanceHistory(db.userId);
  assert.equal(calendar[3].classification, "HALF_DAY");
  assert.equal(statistics.onLeaveDays, 0);
  assert.equal(statistics.approvedLeaveDays, 1);
});

test("calendar changes and eligibility take precedence without losing approved entitlement", async (t) => {
  const db = setup(t);
  db.leave();
  db.holidays.push({ date });
  assert.equal(
    (await getTodayAttendance(db.userId)).unavailableReason,
    "HOLIDAY",
  );
  assert.equal(
    (await getAttendanceHistory(db.userId)).calendar[3].classification,
    "HOLIDAY",
  );
  db.employee.attendanceStartDate = null;
  assert.equal(
    (await getTodayAttendance(db.userId)).unavailableReason,
    "ATTENDANCE_NOT_CONFIGURED",
  );
  const result = await getAttendanceHistory(db.userId);
  assert.equal(result.calendar[3].classification, "NOT_ELIGIBLE");
  assert.equal(result.statistics.approvedLeaveDays, 1);
  assert.equal(result.statistics.onLeaveDays, 0);
});

test("past, current, future and changed weekday precedence", async (t) => {
  const db = setup(t);
  const coverage = new Map();
  for (const slot of [first, full]) {
    db.requests.length = 0;
    db.leave(slot);
    const leave = await coverageForDay(db.employeeId, date);
    for (const d of ["04", "05", "06", "09"])
      coverage.set("2027-01-" + d, leave);
    const entries = buildMonthlyCalendar({
      start: date,
      end: new Date("2027-01-10"),
      today: "2027-01-05",
      attendanceStartDate: date,
      workingDays: [1, 2, 3, 4, 5],
      holidays: [],
      records: [],
      coverage,
    });
    assert.deepEqual(
      entries.slice(0, 3).map((e) => e.classification),
      slot === full
        ? ["ON_LEAVE", "ON_LEAVE", "ON_LEAVE"]
        : ["ABSENT", "PENDING", "PENDING"],
    );
    assert.equal(entries[5].classification, "WEEKLY_OFF");
    const stats = calculateMonthlyStatistics(entries, "2027-01-05");
    assert.equal(stats.uncoveredAbsenceDays, slot === full ? 0 : 0.5);
    assert.equal(stats.approvedLeaveDays, slot === full ? 4 : 2);
    assert.equal(
      stats.onLeaveDays +
        stats.pendingWorkingDays +
        stats.absentDays +
        stats.weeklyOffs,
      6,
    );
  }
});

for (const [classification, absent] of [
  ["PRESENT", 0],
  ["HALF_DAY", 0.5],
  ["INSUFFICIENT_HOURS", 1],
  ["ABSENT", 1],
  ["INCOMPLETE", 0],
  ["CLOCKED_IN", 0],
]) {
  test("uncovered absence for " + classification, () => {
    const entry = {
      classification,
      isEligible: true,
      dayType: "WORKING_DAY",
      date: "2027-01-04",
    };
    const value = (patch) =>
      calculateMonthlyStatistics([{ ...entry, ...patch }], "2027-01-05")
        .uncoveredAbsenceDays;
    assert.equal(value({}), absent);
    assert.equal(
      value({ leave: { approvedDays: 0.5, paidDays: 0.5, unpaidDays: 0 } }),
      Math.max(0, absent - 0.5),
    );
    for (const patch of [
      { date: "2027-01-05" },
      { date: "2027-01-06" },
      { isEligible: false },
      { dayType: "HOLIDAY" },
      { dayType: "WEEKLY_OFF" },
    ])
      assert.equal(value(patch), 0);
  });
}

// Simulated driver retries discard draft writes and expose a competing commit.
function retry(db, change) {
  db.attempts = 0;
  db.retry = () => {
    db.employee.leaveCoordinationVersion++;
    change();
  };
}

for (const slot of [full, second]) {
  test("mock approval wins clock-in race for " + slot, async (t) => {
    const db = setup(t);
    if (slot === second) db.leave(first);
    retry(db, () => db.leave(slot));
    await assert.rejects(clockIn(db.userId), conflict(blocked));
    assert.equal(db.attempts, 2);
    assert.equal(db.attendance.length, 0);
    assert.equal(db.employee.leaveCoordinationVersion, 4);
  });

  test("mock clock-in wins approval race for " + slot, async (t) => {
    const db = setup(t);
    if (slot === second) db.leave(first);
    const pending = await submitLeave(db.userId, application(slot));
    retry(db, () =>
      db.attendance.push({
        date,
        employeeId: db.employeeId,
        clockInAt: new Date(),
      }),
    );
    await assert.rejects(
      db.approve(pending.request.id),
      conflict(slot === full ? "ATTENDANCE_EXISTS" : review),
    );
    assert.equal(db.balance.consumedUnits, 4);
    assert.equal(db.requests.at(-1).status, "PENDING");
  });
}

test("mock clock-out wins before half-day approval and another half then conflicts", async (t) => {
  const db = setup(t);
  const pending = await submitLeave(db.userId, application(first));
  const other = await submitLeave(db.userId, application(second));
  await clockIn(db.userId);
  await assert.rejects(db.approve(pending.request.id), conflict(review));
  t.mock.timers.tick(10800000);
  await clockOut(db.userId);
  await db.approve(pending.request.id);
  await assert.rejects(db.approve(other.request.id), conflict(review));
});

test("mock opposite-half approvals revalidate and combine with no attendance", async (t) => {
  const db = setup(t);
  const pending = await submitLeave(db.userId, application(first));
  retry(db, () => db.leave(second, false));
  await db.approve(pending.request.id);
  assert.equal((await getTodayAttendance(db.userId)).leave.coverage, full);
  assert.equal(db.balance.consumedUnits, 5);
});

test("mock retry captures original clock times and supports legacy version", async (t) => {
  const db = setup(t);
  delete db.employee.leaveCoordinationVersion;
  db.retry = () => t.mock.timers.tick(1000);
  const opened = await clockIn(db.userId);
  assert.equal(db.employee.leaveCoordinationVersion, 1);
  assert.equal(opened.attendance.clockInAt, new Date(start).toISOString());
  db.attempts = 0;
  const closed = await clockOut(db.userId);
  assert.equal(closed.attendance.workingDurationSeconds, 1);
  assert.equal(db.employee.leaveCoordinationVersion, 2);
});

test("mock conditional clock-out failure rolls back and releases the session", async (t) => {
  const db = setup(t);
  await clockIn(db.userId);
  db.miss = true;
  await assert.rejects(clockOut(db.userId), { statusCode: 409 });
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.employee.leaveCoordinationVersion, 4);
  assert.equal(db.ended, 2);
});

test("invalid versions, unavailable transactions and ambiguous commits never fall back", async (t) => {
  const db = setup(t);
  for (const version of [-1, 0.5, null, Number.MAX_SAFE_INTEGER]) {
    db.employee.leaveCoordinationVersion = version;
    await assert.rejects(clockIn(db.userId), { statusCode: 500 });
  }
  db.employee.leaveCoordinationVersion = 3;
  db.unsupported = true;
  await assert.rejects(clockIn(db.userId), { statusCode: 503 });
  db.unsupported = false;
  db.attempts = 0;
  db.beforeCommit = {
    hasErrorLabel: (label) => label === "UnknownTransactionCommitResult",
  };
  await assert.rejects(clockIn(db.userId), { statusCode: 503 });
  assert.equal(db.attempts, 1);
  assert.equal(db.attendance.length, 0);
  assert.equal(db.employee.leaveCoordinationVersion, 3);
});

test("mock competing clock-ins and clock-outs expose the winner on retry", async (t) => {
  const db = setup(t);
  retry(db, () =>
    db.attendance.push({
      _id: id(),
      employeeId: db.employeeId,
      date,
      clockInAt: new Date(start),
      clockOutAt: null,
      workingDurationSeconds: null,
      classification: null,
      policySnapshot: {
        timezone: "Asia/Kolkata",
        expectedClockIn: "10:00",
        expectedClockOut: "17:00",
        fullDayMinimumSeconds: 25200,
        halfDayMinimumSeconds: 10800,
        lateGraceMinutes: 15,
      },
      isLate: false,
    }),
  );
  await assert.rejects(clockIn(db.userId), {
    statusCode: 409,
    message: "You have already clocked in today.",
  });
  assert.equal(db.attendance.length, 1);
  t.mock.timers.tick(25200000);
  retry(db, () => {
    db.attendance[0] = {
      ...db.attendance[0],
      clockOutAt: new Date(start + 10800000),
      classification: "HALF_DAY",
      workingDurationSeconds: 10800,
    };
  });
  await assert.rejects(clockOut(db.userId), {
    statusCode: 409,
    message: "Today's attendance has already been completed.",
  });
  assert.equal(db.attendance[0].workingDurationSeconds, 10800);
  assert.equal(db.employee.leaveCoordinationVersion, 5);
});

test("calendar reporting separates December and January in the organization timezone", async (t) => {
  const db = setup(t);
  db.employee.attendanceStartDate = new Date("2026-01-01");
  db.leave(full, false, "APPROVED", new Date("2026-12-31"));
  db.leave(first, true, "APPROVED", new Date("2027-01-01"));
  const december = await getAttendanceHistory(db.userId, {
    year: 2026,
    month: 12,
  });
  const january = await getAttendanceHistory(db.userId);
  assert.equal(december.calendar.at(-1).classification, "ON_LEAVE");
  assert.equal(december.statistics.unpaidLeaveDays, 1);
  assert.equal(january.calendar[0].classification, "ABSENT");
  assert.equal(january.statistics.paidLeaveDays, 0.5);
  assert.equal(january.statistics.uncoveredAbsenceDays, 0.5);
});
