import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { ATTENDANCE_CONFIG as config, validateAttendanceConfig } from "#src/config/attendance";
import {
  ATTENDANCE_STATUS, ATTENDANCE_CLASSIFICATION as types,
  ATTENDANCE_CALENDAR_STATUS, ATTENDANCE_DAY_TYPES,
} from "#src/constants/attendanceStatus";
import { Attendance } from "#src/modules/attendance/models/attendance.model";
import { organizationTime } from "#src/modules/attendance/utils/attendance.utils";
import { Employee } from "#src/modules/employees/models/employee.model";
import { validateProfileUpdate } from "#src/modules/employees/validators/employee.validator";
import {
  getEmployeeProfile, getEmployeeDirectory, getDirectoryEmployeeById,
} from "#src/modules/employees/services/employee.service";
import { PERMISSIONS, PERMISSION_VALUES } from "#src/constants/permissions";
import { ROLES, SYSTEM_ROLE_DEFINITIONS } from "#src/constants/roles";

const { workingDays, ...policySnapshot } = config;
const open = {
  employeeId: new mongoose.Types.ObjectId(), date: "2026-12-23",
  clockInAt: new Date("2026-12-23T04:30:00Z"), isLate: false, policySnapshot,
};
function completed(seconds, classification) {
  return { ...open, workingDurationSeconds: seconds, classification,
    clockOutAt: new Date(open.clockInAt.getTime() + seconds * 1000) };
}
const valid = (changes = {}) => new Attendance({ ...open, ...changes }).validate();
const invalid = (changes) => assert.rejects(valid(changes), { name: "ValidationError" });

test("approved immutable working week and reference policy", () => {
  assert.deepEqual(workingDays, [1, 2, 3, 4, 5]);
  assert.deepEqual(policySnapshot, {
    timezone: "Asia/Kolkata", expectedClockIn: "10:00", expectedClockOut: "17:00",
    halfDayMinimumSeconds: 10800, fullDayMinimumSeconds: 25200, lateGraceMinutes: 15,
  });
  assert.ok(Object.isFrozen(config) && Object.isFrozen(workingDays));
  for (const days of [[], [1, 1], [7], [-1], [1.5]]) {
    assert.throws(() => validateAttendanceConfig({ ...config, workingDays: days }));
  }
});

test("derived statuses are distinct from stored outcomes", () => {
  assert.deepEqual(Object.values(types), ["PRESENT", "HALF_DAY", "INSUFFICIENT_HOURS"]);
  assert.equal(ATTENDANCE_STATUS.COMPLETED, "COMPLETED");
  assert.equal(ATTENDANCE_CALENDAR_STATUS.NOT_ELIGIBLE, "NOT_ELIGIBLE");
  assert.equal(ATTENDANCE_DAY_TYPES.WORKING_DAY, "WORKING_DAY");
  assert.equal(Attendance.schema.path("status"), undefined);
  assert.equal(Attendance.schema.path("userId"), undefined);
});

test("only one employee-date unique index is declared", () => {
  const indexes = Attendance.schema.indexes();
  assert.equal(indexes.length, 1);
  assert.deepEqual(Object.entries(indexes[0][0]), [["employeeId", 1], ["date", 1]]);
  assert.equal(indexes[0][1].unique, true);
  assert.equal(Attendance.collection.name, "attendances");
  assert.equal(Attendance.schema.path("employeeId").options.ref, "Employee");
});

test("open defaults, snapshot structure and immutable fields", async () => {
  const doc = new Attendance(open);
  await doc.validate();
  for (const key of ["clockOutAt", "classification", "workingDurationSeconds"]) assert.equal(doc[key], null);
  assert.deepEqual(doc.policySnapshot.toObject(), policySnapshot);
  for (const key of ["employeeId", "date", "clockInAt", "policySnapshot", "isLate"]) {
    assert.equal(Attendance.schema.path(key).options.immutable, true);
  }
});

test("required attendance and snapshot fields", async () => {
  for (const key of Object.keys(open)) await invalid({ [key]: undefined });
  for (const key of Object.keys(policySnapshot)) {
    await invalid({ policySnapshot: { ...policySnapshot, [key]: undefined } });
  }
  await invalid({ employeeId: "bad" });
  await invalid({ isLate: "false" });
});

test("reject invalid dates, timestamps and calendar mismatches", async () => {
  for (const date of ["2026-02-29", "bad", new Date(NaN), new Date("2026-12-23T00:00:00.001Z"), "2026-12-24"]) {
    await invalid({ date });
  }
  for (const clockInAt of [new Date(NaN), "2026-02-30T04:30:00Z", "invalid", "2026-12-23T04:30:00"]) {
    await invalid({ clockInAt });
  }
  await invalid({ clockOutAt: "invalid" });
});

test("open sessions cannot have final or derived outcomes", async () => {
  await invalid({ workingDurationSeconds: 0 });
  for (const classification of Object.values(ATTENDANCE_CALENDAR_STATUS)) await invalid({ classification });
});

for (const [seconds, classification] of [
  [0, types.INSUFFICIENT_HOURS], [10799, types.INSUFFICIENT_HOURS],
  [10800, types.HALF_DAY], [25199, types.HALF_DAY],
  [25200, types.PRESENT], [25201, types.PRESENT],
]) {
  test("duration boundary " + seconds, () => valid(completed(seconds, classification)));
}

test("floor gross seconds and reject inconsistent finalization", async () => {
  const row = completed(25199, types.HALF_DAY);
  row.clockOutAt.setMilliseconds(999);
  await valid(row);
  for (const workingDurationSeconds of [null, -1, 1.2, 25200, Number.MAX_SAFE_INTEGER + 1]) {
    await invalid({ ...row, workingDurationSeconds });
  }
  for (const classification of [null, "ABSENT", types.PRESENT]) await invalid({ ...row, classification });
  await invalid({ ...completed(0, types.INSUFFICIENT_HOURS), clockOutAt: new Date(open.clockInAt - 1) });
});

for (const [time, isLate] of [
  ["09:59:59.999", false], ["10:00:00.000", false], ["10:14:59.999", false],
  ["10:15:00.000", false], ["10:15:00.001", true], ["10:16:00.000", true],
]) {
  test("punctuality at " + time + " IST", async () => {
    const clockInAt = "2026-12-23T" + time + "+05:30";
    await valid({ clockInAt, isLate });
    await invalid({ clockInAt, isLate: !isLate });
  });
}

test("reject invalid policy snapshots and configuration", async () => {
  for (const changes of [
    { expectedClockIn: "9:30" }, { expectedClockOut: "24:00" }, { expectedClockOut: "10:00" },
    { timezone: "Invalid/Zone" }, { fullDayMinimumSeconds: 86400 }, { halfDayMinimumSeconds: 0 },
    { halfDayMinimumSeconds: 25200 }, { halfDayMinimumSeconds: 25201 }, { lateGraceMinutes: -1 },
    { lateGraceMinutes: 840 }, { lateGraceMinutes: 1.5 }, { fullDayMinimumSeconds: 25000.1 },
  ]) {
    assert.throws(() => validateAttendanceConfig({ ...config, ...changes }));
    await invalid({ policySnapshot: { ...policySnapshot, ...changes } });
  }
});

test("historical threshold and reference time override current rules", async () => {
  const row = completed(25200, types.PRESENT);
  await valid(row);
  const historical = { ...policySnapshot, fullDayMinimumSeconds: 28800, expectedClockIn: "09:00" };
  await valid({ ...row, policySnapshot: historical, classification: types.HALF_DAY, isLate: true });
  await invalid({ ...row, policySnapshot: historical, isLate: true });
  await valid({ ...completed(24600, types.HALF_DAY), clockInAt: "2026-12-23T04:40:00Z",
    clockOutAt: "2026-12-23T11:30:00Z" });
});

test("Kolkata year boundary and overnight rejection", async () => {
  const before = new Date("2026-12-31T18:29:59.999Z");
  const after = new Date("2026-12-31T18:30:00.000Z");
  assert.equal(organizationTime(before, config.timezone).date, "2026-12-31");
  assert.equal(organizationTime(after, config.timezone).date, "2027-01-01");
  const row = { ...completed(0, types.INSUFFICIENT_HOURS), date: "2026-12-31",
    clockInAt: before, clockOutAt: before, isLate: true };
  await valid(row);
  await invalid({ ...row, clockOutAt: after });
  await valid({ date: "2027-01-01", clockInAt: after });
});

const employee = { userId: open.employeeId, employeeCode: "TEST", firstName: "Test", lastName: "Employee" };
test("employee eligibility defaults to null and preserves original indexes", async () => {
  const doc = new Employee(employee);
  await doc.validate();
  assert.equal(doc.attendanceStartDate, null);
  assert.deepEqual(Employee.schema.indexes().map(([key, options]) => [key, options.unique]),
    [[{ userId: 1 }, true], [{ employeeCode: 1 }, true]]);
  for (const date of ["2000-02-29", "2099-01-01"]) {
    const eligible = new Employee({ ...employee, attendanceStartDate: date });
    await eligible.validate();
    assert.equal(eligible.attendanceStartDate.toISOString(), date + "T00:00:00.000Z");
  }
  for (const date of ["2027-02-29", new Date(NaN), new Date("2027-01-01T01:00:00Z")]) {
    await assert.rejects(new Employee({ ...employee, attendanceStartDate: date }).validate());
  }
});

test("eligibility is protected and omitted from employee responses", async (t) => {
  const row = { ...employee, _id: open.employeeId, attendanceStartDate: new Date() };
  assert.throws(() => validateProfileUpdate({
    is: () => true, body: { attendanceStartDate: "2027-01-01" },
  }, {}, () => {}), (error) => error.errors[0].field === "attendanceStartDate");
  t.mock.method(Employee, "findOne", () => ({ select: () => ({ lean: async () => row }) }));
  t.mock.method(Employee, "aggregate", () => ({ collation: async () =>
    [{ employees: [row], metadata: [{ totalEmployees: 1 }] }] }));
  const list = await getEmployeeDirectory({ search: "", page: 1, limit: 20 });
  t.mock.method(Employee, "aggregate", async () => [row]);
  for (const item of [list.employees[0], await getDirectoryEmployeeById(row._id), await getEmployeeProfile(employee)]) {
    assert.ok(!Object.hasOwn(item, "attendanceStartDate"));
  }
});

test("existing attendance permissions remain recognized", () => {
  for (const permission of [PERMISSIONS.ATTENDANCE_READ_OWN, PERMISSIONS.ATTENDANCE_CREATE_OWN]) {
    assert.ok(PERMISSION_VALUES.includes(permission));
    assert.ok(SYSTEM_ROLE_DEFINITIONS[ROLES.EMPLOYEE].permissions.includes(permission));
  }
});
