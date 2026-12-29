import test from "node:test";
import assert from "node:assert/strict";
import { ATTENDANCE_CONFIG } from "#src/config/attendance";
import { LEAVE_CONFIG as config, validateLeaveConfig } from "#src/config/leave";
import { LEAVE_TYPES, PAID_LEAVE_TYPES } from "#src/constants/leaveTypes";
import { LEAVE_STATUS, LEAVE_DURATION_TYPES } from "#src/constants/leaveStatus";
import { inclusiveDays, durationUnits, unitsToDays } from "#src/modules/leaves/utils/leave.utils";

test("paid policy, units, vocabulary and inherited schedule", () => {
  assert.deepEqual(Object.values(LEAVE_TYPES), ["CASUAL", "SICK", "EARNED", "UNPAID"]);
  assert.deepEqual(Object.values(LEAVE_STATUS), ["PENDING", "APPROVED", "REJECTED", "CANCELLED"]);
  assert.deepEqual(Object.values(LEAVE_DURATION_TYPES), ["FULL_DAY", "FIRST_HALF", "SECOND_HALF"]);
  assert.deepEqual(PAID_LEAVE_TYPES, ["CASUAL", "SICK", "EARNED"]);
  assert.equal(config.workingDays, ATTENDANCE_CONFIG.workingDays);
  assert.equal(config.timezone, "Asia/Kolkata");
  assert.deepEqual([config.maxRequestCalendarDays, config.maxAdvanceDays], [30, 365]);
  const types = Object.values(config.leaveTypes);
  assert.deepEqual(types.map((row) => row.annualUnits), [20, 10, 10, null]);
  assert.deepEqual(types.map((row) => row.isPaid), [true, true, true, false]);
  assert.equal(types.reduce((sum, row) => sum + row.annualUnits, 0), 40);
  for (const obj of [config, config.workingDays, config.leaveTypes, ...types,
    LEAVE_TYPES, PAID_LEAVE_TYPES, LEAVE_STATUS, LEAVE_DURATION_TYPES]) assert.ok(Object.isFrozen(obj));
});

test("invalid leave definitions, flags and limits fail validation", () => {
  const types = config.leaveTypes;
  for (const patch of [
    { unitsPerDay: 1 }, { timezone: "Invalid/Zone" }, { cycleStartMonth: 2 },
    { workingDays: [] }, { workingDays: [2, 2] }, { workingDays: [7] },
    { allowHalfDay: 1 }, { sandwichPolicy: null }, { maxRequestCalendarDays: 1.2 },
    { maxAdvanceDays: 0 }, { maxAdvanceDays: 2 ** 53 }, { leaveTypes: {} },
    { leaveTypes: { ...types, EXTRA: types.SICK } },
    { leaveTypes: { ...types, UNPAID: { ...types.UNPAID, annualUnits: 0 } } },
  ]) assert.throws(() => validateLeaveConfig({ ...config, ...patch }));
  for (const patch of [{ name: " " }, { isPaid: false }, { annualUnits: null },
    { annualUnits: -1 }, { annualUnits: 2 ** 53 }, { annualUnits: 0.5 }]) {
    assert.throws(() => validateLeaveConfig({
      ...config, leaveTypes: { ...types, SICK: { ...types.SICK, ...patch } },
    }));
  }
});

test("inclusive ranges use real UTC calendar dates", () => {
  assert.equal(inclusiveDays("1000-01-01", "1000-01-01"), 1);
  assert.equal(inclusiveDays("9999-12-30", "9999-12-31"), 2);
  assert.equal(inclusiveDays("2028-02-28", "2028-03-01"), 3);
  assert.equal(inclusiveDays("2026-12-31", new Date("2027-01-01")), 2);
  for (const d of ["0999-12-01", "10000-01-01", "2026-02-29", "2028-02-30", "2026-13-01",
    "2026-01-01T00:00:00Z", "01/02/2026", new Date(NaN), new Date(1), null]) {
    assert.throws(() => inclusiveDays(d, d));
  }
  assert.throws(() => inclusiveDays("2026-02-02", "2026-02-01"));
});

test("integer unit conversions reject unsafe and unsupported input", () => {
  assert.deepEqual(Object.values(LEAVE_DURATION_TYPES).map(durationUnits), [2, 1, 1]);
  assert.deepEqual([0, 1, 2, 5].map(unitsToDays), [0, 0.5, 1, 2.5]);
  assert.throws(() => durationUnits("HALF"));
  for (const value of [NaN, Infinity, 2 ** 53, -1, 0.5, "2"]) assert.throws(() => unitsToDays(value));
});
