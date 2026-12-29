import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Holiday } from "#src/modules/holidays/models/holiday.model";
import { Attendance } from "#src/modules/attendance/models/attendance.model";
import { getAttendanceHistory } from "#src/modules/attendance/services/attendance.service";
import { validateAttendanceHistoryQuery } from "#src/modules/attendance/validators/attendance.validator";
import {
  getMonthRange,
  buildMonthlyCalendar,
  calculateMonthlyStatistics,
} from "#src/modules/attendance/utils/attendanceHistory.utils";

function validate(query) {
  const req = { query, get: () => undefined };
  return validateAttendanceHistoryQuery(req, {}, () => req.validatedQuery);
}

test("history query normalizes only supplied values", () => {
  for (const query of [
    {},
    { year: "1000" },
    { month: "1" },
    { month: "01" },
    { month: "09" },
    { year: "9999", month: "12" },
  ]) {
    assert.deepEqual(
      validate(query),
      Object.fromEntries(
        Object.entries(query).map(([key, value]) => [key, Number(value)]),
      ),
    );
  }
});

for (const [field, invalid] of Object.entries({
  year: [
    "0",
    "999",
    "0999",
    "10000",
    "-2026",
    "2026.5",
    "2e3",
    "abc",
    " 2026",
    "",
    2026,
    ["2026"],
    {},
  ],
  month: [
    "0",
    "00",
    "13",
    "-1",
    "1.5",
    "1e1",
    "",
    "1 ",
    "001",
    "abc",
    1,
    ["1"],
    {},
  ],
})) {
  test("history rejects invalid " + field, () => {
    for (const value of invalid) {
      assert.throws(
        () => validate({ [field]: value }),
        (error) =>
          error.statusCode === 400 &&
          error.message === "Validation failed." &&
          error.errors[0].field === field &&
          Boolean(error.errors[0].message),
      );
    }
  });
}

const day = (number) => new Date(Date.UTC(2026, 11, number));
function calendar(options = {}) {
  return buildMonthlyCalendar({
    ...getMonthRange(2026, 12),
    today: "2026-12-09",
    attendanceStartDate: day(1),
    workingDays: [1, 2, 3, 4, 5],
    records: [],
    holidays: [],
    ...options,
  });
}

for (const [year, month, length] of [
  [1000, 1, 31],
  [1900, 2, 28],
  [2000, 2, 29],
  [2026, 2, 28],
  [2028, 2, 29],
  [2026, 4, 30],
  [2026, 12, 31],
  [9999, 12, 31],
]) {
  test("calendar dates for " + year + "-" + month, () => {
    const range = getMonthRange(year, month);
    const entries = calendar(range);
    assert.equal(entries.length, length);
    assert.equal(range.end.getUTCFullYear(), year + Number(month === 12));
    assert.equal(range.end.getUTCMonth(), month % 12);
    assert.equal(range.end.getUTCDate(), 1);
    entries.forEach((entry, i) => {
      assert.equal(
        entry.date,
        [
          year,
          String(month).padStart(2, "0"),
          String(i + 1).padStart(2, "0"),
        ].join("-"),
      );
    });
  });
}

const holiday = (number) => ({
  _id: "h",
  name: "Festival",
  date: day(number),
  type: "FESTIVAL",
});
function session(number, classification = null, seconds = null, isLate = true) {
  const date = day(number);
  const clockInAt = new Date(+date + 5 * 3600000);
  return Object.freeze({
    _id: "a",
    date,
    clockInAt,
    isLate,
    classification,
    workingDurationSeconds: seconds,
    clockOutAt: classification ? new Date(+clockInAt + seconds * 1000) : null,
    policySnapshot: { fullDayMinimumSeconds: 28800 },
  });
}

test("eligibility is inclusive, independent of day type and evaluated daily", () => {
  for (const start of [
    undefined,
    null,
    day(0),
    day(1),
    day(5),
    day(12),
    day(23),
    day(31),
    day(32),
  ]) {
    const entries = calendar({
      attendanceStartDate: start,
      holidays: [holiday(12)],
    });
    entries.forEach((entry, i) => {
      const eligible = start != null && day(i + 1) >= start;
      assert.equal(entry.isEligible, eligible);
      assert.equal(entry.classification === "NOT_ELIGIBLE", !eligible);
    });
    assert.equal(entries[4].dayType, "WEEKLY_OFF");
    assert.equal(entries[11].dayType, "HOLIDAY");
    assert.equal(entries[11].holiday.name, "Festival");
  }
});

test("current records override eligibility and holidays, future records fail", () => {
  const entries = calendar({
    attendanceStartDate: null,
    records: [session(8), session(9)],
    holidays: [holiday(9)],
  });
  assert.equal(entries[7].classification, "INCOMPLETE");
  assert.equal(entries[8].classification, "CLOCKED_IN");
  assert.throws(() => calendar({ records: [session(10)] }), /Future/);
  assert.throws(
    () => calendar({ records: [session(1, "PENDING", 0)] }),
    /Invalid/,
  );
});

test("all ten classifications reconcile independently of schedule and late arrivals", () => {
  const entries = calendar({
    attendanceStartDate: day(3),
    holidays: [2, 3, 7, 12].map(holiday),
    records: [
      session(1, "PRESENT", 28800),
      session(3, "HALF_DAY", 25200, false),
      session(4, "INSUFFICIENT_HOURS", 60, false),
      session(5, "PRESENT", 28800, false),
      session(7),
      session(9),
    ],
  });
  assert.deepEqual(
    entries.slice(0, 12).map((e) => e.classification),
    [
      "PRESENT",
      "NOT_ELIGIBLE",
      "HALF_DAY",
      "INSUFFICIENT_HOURS",
      "PRESENT",
      "WEEKLY_OFF",
      "INCOMPLETE",
      "ABSENT",
      "CLOCKED_IN",
      "PENDING",
      "PENDING",
      "HOLIDAY",
    ],
  );
  assert.deepEqual(entries[2], {
    leave: null,
    date: "2026-12-03",
    dayType: "HOLIDAY",
    isEligible: true,
    classification: "HALF_DAY",
    attendance: {
      id: "a",
      clockInAt: "2026-12-03T05:00:00.000Z",
      clockOutAt: "2026-12-03T12:00:00.000Z",
      workingDurationSeconds: 25200,
      isLate: false,
    },
    holiday: { id: "h", name: "Festival", type: "FESTIVAL" },
  });
  assert.equal(entries[6].attendance.clockOutAt, null);
  assert.equal(entries[8].attendance.workingDurationSeconds, null);
  const stats = calculateMonthlyStatistics(entries, "2026-12-09");
  assert.deepEqual(stats, {
    totalDays: 31,
    workingDays: 19,
    presentDays: 2,
    halfDays: 1,
    absentDays: 1,
    insufficientHoursDays: 1,
    incompleteDays: 1,
    activeDays: 1,
    holidays: 1,
    weeklyOffs: 6,
    pendingWorkingDays: 16,
    notEligibleDays: 1,
    lateArrivals: 3,
    totalWorkingDurationSeconds: 82860,
    onLeaveDays: 0,
    approvedLeaveDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    uncoveredAbsenceDays: 2,
  });
  const zero = calendar({ records: [session(1, "INSUFFICIENT_HOURS", 0)] });
  assert.equal(calculateMonthlyStatistics(zero).totalWorkingDurationSeconds, 0);
});

const userId = new mongoose.Types.ObjectId();
const employeeId = new mongoose.Types.ObjectId();
const employee = { _id: employeeId, attendanceStartDate: day(23) };
function setup(t, now = "2026-12-31T18:29:59.999Z", owner = employee) {
  t.mock.method(LeaveRequest.collection, "find", () => ({
    toArray: async () => [],
  }));
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(now) });
  const writes = [
    "create",
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "deleteOne",
    "deleteMany",
    "bulkWrite",
  ];
  const spies = [Employee, Attendance, Holiday].flatMap((model) => [
    ...writes.map((method) => t.mock.method(model, method, assert.fail)),
    t.mock.method(model.prototype, "save", assert.fail),
  ]);
  t.after(() => spies.forEach((spy) => assert.equal(spy.mock.callCount(), 0)));
  const lookup = t.mock.method(
    Employee.collection,
    "findOne",
    async (filter) => {
      assert.deepEqual(filter, { userId });
      return owner;
    },
  );
  const records = [];
  const holidays = [];
  function find(model, rows) {
    return t.mock.method(model.collection, "find", ({ date, employeeId }) => ({
      toArray: async () =>
        rows.filter(
          (row) =>
            (!employeeId || row.employeeId.equals(employeeId)) &&
            row.date >= date.$gte &&
            row.date < date.$lt,
        ),
    }));
  }
  return {
    lookup,
    records,
    holidays,
    attendance: find(Attendance, records),
    holiday: find(Holiday, holidays),
  };
}

test("bounded reads preserve ownership, finalized policy and changed holidays", async (t) => {
  const db = setup(t);
  db.records.push(
    { ...session(23, "HALF_DAY", 25200), employeeId },
    { ...session(24), employeeId },
    { ...session(0), employeeId },
    { ...session(25), employeeId: new mongoose.Types.ObjectId() },
  );
  db.holidays.push(holiday(23), holiday(32));
  const result = await getAttendanceHistory(userId);
  const date = { $gte: day(1), $lt: day(32) };
  for (const spy of [db.lookup, db.attendance, db.holiday])
    assert.equal(spy.mock.callCount(), 1);
  assert.deepEqual(db.attendance.mock.calls[0].arguments[0], {
    employeeId,
    date,
  });
  assert.deepEqual(db.holiday.mock.calls[0].arguments[0], { date });
  assert.equal(result.calendar[22].classification, "HALF_DAY");
  assert.equal(result.calendar[22].dayType, "HOLIDAY");
  assert.equal(result.calendar[23].classification, "INCOMPLETE");
  assert.equal(result.calendar[24].attendance, null);
  assert.equal(result.statistics.totalWorkingDurationSeconds, 25200);
});

test("Kolkata midnight changes defaults, incomplete and absent together", async (t) => {
  const db = setup(t);
  const before = await getAttendanceHistory(userId);
  assert.equal(before.today, "2026-12-31");
  assert.equal(before.serverTime, "2026-12-31T18:29:59.999Z");
  assert.equal(before.calendar.at(-1).classification, "PENDING");
  db.records.push({ ...session(31), employeeId });
  assert.equal(
    (await getAttendanceHistory(userId)).calendar.at(-1).classification,
    "CLOCKED_IN",
  );
  t.mock.timers.tick(1);
  const after = await getAttendanceHistory(userId);
  assert.equal(after.today, "2027-01-01");
  assert.equal(after.serverTime, "2026-12-31T18:30:00.000Z");
  assert.equal(after.calendar[0].classification, "PENDING");
  const past = () => getAttendanceHistory(userId, { year: 2026, month: 12 });
  assert.equal((await past()).calendar.at(-1).classification, "INCOMPLETE");
  db.records.pop();
  assert.equal((await past()).calendar.at(-1).classification, "ABSENT");
  assert.equal((await getAttendanceHistory(userId, { year: 2026 })).month, 1);
  const future = await getAttendanceHistory(userId, { month: 2 });
  assert.equal(future.year, 2027);
  assert.equal(future.statistics.pendingWorkingDays, 20);
  const november = await getAttendanceHistory(userId, {
    year: 2026,
    month: 11,
  });
  assert.equal(november.statistics.notEligibleDays, 30);
  assert.equal(november.statistics.workingDays, 0);
  assert.equal(november.statistics.absentDays, 0);
  assert.equal(november.statistics.totalWorkingDurationSeconds, 0);
});

for (const [owner, statusCode] of [
  [null, 404],
  [{ ...employee, attendanceStartDate: "invalid" }, 500],
]) {
  test(
    "invalid employee returns " + statusCode + " before calendar reads",
    async (t) => {
      const db = setup(t, undefined, owner);
      await assert.rejects(getAttendanceHistory(userId), { statusCode });
      assert.equal(
        db.attendance.mock.callCount() + db.holiday.mock.callCount(),
        0,
      );
    },
  );
}

for (const source of ["lookup", "holiday", "attendance"]) {
  test("propagates failure from " + source, async (t) => {
    const db = setup(t);
    db[source].mock.mockImplementation(() => {
      throw new Error("read failed");
    });
    await assert.rejects(getAttendanceHistory(userId), /read failed/);
  });
}
