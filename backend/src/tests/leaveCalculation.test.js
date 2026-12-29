import test from "node:test";
import assert from "node:assert/strict";
import { parseApplication } from "#src/modules/leaves/validators/leave.validator";
import { getLeaveTypes } from "#src/modules/leaves/services/leave.service";
import { inclusiveDays } from "#src/modules/leaves/utils/leave.utils";
import {
  dateConflicts, calculateCharges, overlapConflicts, publicCharges,
} from "#src/modules/leaves/utils/leaveCalculation";

const input = {
  startDate: "2027-01-04", endDate: "2027-01-04", durationType: "FULL_DAY",
  leaveType: "CASUAL", reason: "  Personal commitments.  ",
};
const durations = ["FULL_DAY", "FIRST_HALF", "SECOND_HALF"];

test("policy uses ordered public days and supported durations", () => {
  const types = getLeaveTypes();
  assert.deepEqual(types.leaveTypes.map((t) => [t.code, t.annualEntitlementDays, t.isPaid]), [
    ["CASUAL", 10, true], ["SICK", 5, true], ["EARNED", 5, true], ["UNPAID", null, false],
  ]);
  assert.deepEqual(types.durationTypes, durations);
  assert.equal(types.timezone, "Asia/Kolkata");
  assert.equal(types.leaveCycle, "CALENDAR_YEAR");
  assert.deepEqual(types.policy, {
    maxAdvanceDays: 365, maxRequestCalendarDays: 30, allowHalfDay: true,
    allowBackdatedRequests: false, allowCrossYearRequests: false, sandwichPolicy: false,
  });
});

test("strict five-field application schema, real calendar dates and trimmed reason", () => {
  const invalid = (value) => assert.throws(() => parseApplication(value), { statusCode: 400 });
  for (const body of [null, 1, [], "leave", false, undefined]) invalid(body);
  for (const key of Object.keys(input)) {
    const row = { ...input };
    delete row[key];
    invalid(row);
  }
  for (const field of ["employeeId", "userId", "year", "status", "chargeableDates", "policySnapshot",
    "totalUnits", "totalDays", "isPaid", "leaveCoordinationVersion", "unknown"]) invalid({ ...input, [field]: 1 });
  for (const [field, values] of Object.entries({
    leaveType: ["casual", "HOLIDAY", ["CASUAL"], 1],
    durationType: ["HALF", null, {}, "first_half"],
    startDate: ["2026-02-29", "2027-01-05", "2027-01-04T00:00:00Z", "04/01/2027", "0999-01-01", 0],
    endDate: ["2027-02-30", "2027-01-03", "2027-1-4", "10000-01-01"],
    reason: ["", "   ", " abcd ", "x".repeat(501), {}, 12345, ["hello"]],
  })) for (const value of values) invalid({ ...input, [field]: value });
  for (const durationType of durations) {
    const data = parseApplication({ ...input, durationType });
    assert.equal(data.reason, input.reason.trim());
    assert.equal(+data.startDate, Date.UTC(2027, 0, 4));
    if (durationType !== "FULL_DAY") invalid({ ...input, durationType, endDate: "2027-01-05" });
  }
});

test("Kolkata New Year, inclusive limits, both advance endpoints and cross-year conflict", () => {
  const now = new Date("2026-12-31T18:30:00.000Z");
  function codes(startDate, endDate = startDate) {
    const data = parseApplication({ ...input, startDate, endDate });
    return dateConflicts(data, now, inclusiveDays(startDate, endDate)).map((c) => c.code);
  }
  assert.deepEqual(codes("2026-12-31"), ["BACKDATED_REQUEST"]);
  assert.deepEqual(codes("2027-01-01", "2027-01-30"), []);
  assert.deepEqual(codes("2027-01-31", "2027-03-02"), ["REQUEST_DURATION_EXCEEDED"]);
  assert.deepEqual(codes("2028-01-01"), []);
  assert.deepEqual(codes("2028-01-01", "2028-01-02"), ["ADVANCE_LIMIT_EXCEEDED"]);
  assert.deepEqual(codes("2028-01-02"), ["ADVANCE_LIMIT_EXCEEDED"]);
  assert.deepEqual(codes("2027-12-31", "2028-01-01"), ["CROSS_YEAR_REQUEST"]);
});

test("working days span a weekend and holiday precedence excludes each date once", () => {
  const data = parseApplication({ ...input, endDate: "2027-01-11" });
  const plain = calculateCharges(data, []);
  assert.equal(plain.totalUnits, 12);
  assert.equal(plain.excludedDays.length, 2);
  const holidays = ["2027-01-05", "2027-01-09"].map((date) =>
    ({ date: new Date(date), _id: 7, name: "Festival", type: "FESTIVAL", description: "private" }));
  const result = calculateCharges(data, holidays);
  assert.deepEqual(result.excludedDays.map((d) => d.reason), ["HOLIDAY", "HOLIDAY", "WEEKLY_OFF"]);
  assert.deepEqual(result.excludedDays[1].holiday, { id: "7", name: "Festival", type: "FESTIVAL" });
  assert.deepEqual(publicCharges(result.chargeableDates).map((d) => d.date.slice(-2)), ["04","06","07","08","11"]);
  assert.equal(result.totalUnits, 10);
  const leap = parseApplication({ ...input, startDate: "2028-02-28", endDate: "2028-03-01" });
  assert.equal(calculateCharges(leap, []).totalUnits, 6);
});

for (const durationType of durations) {
  test(durationType + " works only on chargeable dates", () => {
    const data = parseApplication({ ...input, durationType });
    const charges = calculateCharges(data, []);
    assert.equal(charges.totalUnits, durationType === "FULL_DAY" ? 2 : 1);
    assert.equal(publicCharges(charges.chargeableDates)[0].days, charges.totalUnits / 2);
    assert.equal(calculateCharges(data, [{ date: data.startDate }]).totalUnits, 0);
    const weekend = new Date("2027-01-09");
    assert.equal(calculateCharges({ startDate: weekend, endDate: weekend, durationType }, []).totalUnits, 0);
  });
  for (const other of durations) {
    test(durationType + " against " + other, () => {
      const date = new Date(input.startDate);
      const conflicts = overlapConflicts([{ date, durationType }], [{
        _id: "a", status: "APPROVED", chargeableDates: [{ date, durationType: other }],
      }]);
      const opposite = durationType !== other && ![durationType, other].includes("FULL_DAY");
      assert.equal(conflicts.length, opposite ? 0 : 1);
    });
  }
}
