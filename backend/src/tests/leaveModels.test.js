import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";
import { Employee } from "#src/modules/employees/models/employee.model";

const employeeId = new mongoose.Types.ObjectId();
const userId = new mongoose.Types.ObjectId();
const startDate = "2026-12-24";
const charge = (date, durationType = "FULL_DAY", units = 2) => ({ date, durationType, units });
const snapshot = {
  isPaid: true, timezone: "Asia/Kolkata", unitsPerDay: 2, workingDays: [1, 2, 3, 4, 5],
  sandwichPolicy: false, maxRequestCalendarDays: 30,
};
const identity = { employeeId, year: 2026, leaveType: "CASUAL" };
const request = {
  ...identity, startDate, endDate: startDate, reason: "  Sample request  ",
  durationType: "FULL_DAY", chargeableDates: [charge(startDate)], totalUnits: 2,
  policySnapshot: snapshot,
};
const review = { reviewedBy: userId, reviewedAt: new Date("2026-12-12T01:30:00Z") };
const cancel = { cancelledBy: userId, cancelledAt: review.reviewedAt };

async function valid(patch = {}) {
  const row = new LeaveRequest({ ...request, ...patch });
  await row.validate();
  return row;
}

test("pending application has trimmed reason, canonical dates and structured snapshots", async () => {
  const row = await valid();
  assert.equal(row.status, "PENDING");
  assert.equal(row.reason, "Sample request");
  assert.equal(row.startDate.toISOString(), "2026-12-24T00:00:00.000Z");
  assert.equal(row.policySnapshot._id, undefined);
  assert.equal(row.chargeableDates[0]._id, undefined);
  for (const key of ["reviewedBy", "reviewedAt", "reviewRemarks", "cancelledBy", "cancelledAt"]) {
    assert.equal(row[key], null);
  }
  await valid({ leaveType: "UNPAID", policySnapshot: { ...snapshot, isPaid: false } });
  await valid({ endDate: "2026-12-28", totalUnits: 4,
    chargeableDates: [charge(startDate), charge("2026-12-28")] });
});

for (const durationType of ["FIRST_HALF", "SECOND_HALF"]) {
  test("single " + durationType, async () => {
    await valid({ durationType, totalUnits: 1, chargeableDates: [charge(startDate, durationType, 1)] });
  });
}

test("stored calendar and range limit survive later policy changes", async () => {
  const range = {
    startDate: "2026-12-01", endDate: "2026-12-31",
    chargeableDates: [charge("2026-12-05")],
  };
  await valid({ ...range, policySnapshot: { ...snapshot, workingDays: [6], maxRequestCalendarDays: 31 } });
  await assert.rejects(valid({ ...range, chargeableDates: [charge(startDate)] }));
  await valid({ ...range, endDate: "2026-12-30", chargeableDates: [charge(startDate)] });
});

for (const [category, patches] of Object.entries({
  identity: [{ employeeId: undefined }, { employeeId: "bad" }, { leaveType: "OTHER" },
    { status: "DRAFT" }, { durationType: "MIXED" }, { year: 2026.1 }, { year: "2026" },
    { year: 999 }, { year: 10000 }, { year: 2025 }],
  dates: [{ startDate: "2026-02-30" }, { endDate: "2026-12-24T00:00:00Z" },
    { startDate: new Date(NaN) }, { endDate: new Date("2026-12-24T00:00:01Z") },
    { endDate: "2026-12-23" }, { endDate: "2027-01-01" }],
  charges: [undefined, [], [null], charge(startDate), [charge("2026-12-23")],
    [charge(startDate), charge(startDate)], [charge("2026-12-25"), charge(startDate)],
    [charge("2026-12-26")], [charge(startDate, "FIRST_HALF", 1)],
    [charge(startDate, "FULL_DAY", 1)], [charge(startDate, "FULL_DAY", "2")],
    [charge("2026-12-24T00:00:00Z")]].map((chargeableDates) => ({
      chargeableDates, endDate: "2026-12-28", totalUnits: Array.isArray(chargeableDates) ? chargeableDates.length * 2 : 2,
    })),
  totals: [0, -1, 1, 3, 1.5, "2", 2 ** 53].map((totalUnits) => ({ totalUnits })),
  half: [
    { durationType: "FIRST_HALF", endDate: "2026-12-25", totalUnits: 1,
      chargeableDates: [charge(startDate, "FIRST_HALF", 1)] },
    { durationType: "SECOND_HALF", chargeableDates: [charge(startDate, "SECOND_HALF", 1),
      charge(startDate, "SECOND_HALF", 1)] },
    { durationType: "FIRST_HALF", chargeableDates: [charge(startDate, "FIRST_HALF", 2)] },
  ],
  reason: [undefined, "", "   ", " abcd ", "x".repeat(501), 123456].map((reason) => ({ reason })),
  snapshot: [{ policySnapshot: undefined }, ...[
    { isPaid: false }, { timezone: "invalid" }, { unitsPerDay: 1 }, { workingDays: [4, 4] },
    { workingDays: [4, "5"] }, { sandwichPolicy: "false" }, { maxRequestCalendarDays: 0 },
  ].map((patch) => ({ policySnapshot: { ...snapshot, ...patch } }))],
  metadata: [review, cancel, { reviewRemarks: "Pending" }, { status: "APPROVED" },
    { ...review, status: "APPROVED", reviewedAt: new Date(NaN) },
    { ...review, status: "APPROVED", reviewRemarks: "x".repeat(501) },
    { ...review, status: "REJECTED", reviewRemarks: "  " }, { ...review, status: "REJECTED" },
    { ...review, ...cancel, status: "CANCELLED" }, { status: "CANCELLED", cancelledBy: userId },
    { ...cancel, status: "CANCELLED", cancelledAt: "invalid" }, { ...review, ...cancel, status: "APPROVED" }],
})) {
  test("request rejects invalid " + category, async () => {
    for (const [index, patch] of patches.entries()) {
      await assert.rejects(valid(patch), { name: "ValidationError" }, category + " case " + index);
    }
  });
}

test("reviewed and cancelled states accept only their metadata", async () => {
  await valid({ ...review, status: "APPROVED" });
  await valid({ ...review, status: "REJECTED", reviewRemarks: "Not available" });
  await valid({ ...cancel, status: "CANCELLED" });
});

test("identity immutability, timestamps and exact index declarations", () => {
  for (const model of [LeaveBalance, LeaveRequest]) {
    assert.ok(model.schema.options.timestamps);
    for (const key of Object.keys(model === LeaveRequest ? request : identity)) {
      assert.equal(model.schema.path(key).options.immutable, true);
    }
  }
  assert.deepEqual(LeaveRequest.schema.indexes().map(([key]) => key), [
    { employeeId: 1, createdAt: -1, _id: -1 }, { employeeId: 1, status: 1, startDate: 1, endDate: 1 },
  ]);
  assert.deepEqual(LeaveBalance.schema.indexes().map(([key, opts]) => [key, opts.unique]),
    [[{ employeeId: 1, year: 1, leaveType: 1 }, true]]);
});

test("persisted application details resist assignment and nested array mutations", async () => {
  const original = (await valid()).toObject();
  const row = LeaveRequest.hydrate(original);
  row.reason = "Changed reason";
  assert.equal(row.reason, original.reason);
  row.status = "APPROVED";
  Object.assign(row, review);
  await row.validate();
  row.policySnapshot.workingDays.push(6);
  await assert.rejects(row.validate(), /cannot change/);
  const changed = LeaveRequest.hydrate(original);
  changed.chargeableDates.splice(0, 1, charge(startDate));
  await assert.rejects(changed.validate(), /cannot change/);
});

test("paid balances support custom allocations and derived availability", async () => {
  for (const leaveType of ["CASUAL", "SICK", "EARNED"]) {
    const row = new LeaveBalance({ ...identity, leaveType, allocatedUnits: 7 });
    await row.validate();
    assert.deepEqual([row.reservedUnits, row.consumedUnits, row.availableUnits], [0, 0, 7]);
    row.reservedUnits = 2;
    row.consumedUnits = 5;
    await row.validate();
    assert.equal(row.availableUnits, 0);
    assert.ok(!Object.hasOwn(row.toObject(), "availableUnits"));
  }
  await new LeaveBalance({ ...identity, allocatedUnits: 0 }).validate();
});

test("balance rejects invalid counters, identities and over-allocation", async () => {
  const invalid = [{ leaveType: "UNPAID" }, { year: 10000 }, { reservedUnits: 6 }, { consumedUnits: 6 },
    { reservedUnits: 2, consumedUnits: 4 }, { allocatedUnits: Number.MAX_SAFE_INTEGER,
      reservedUnits: Number.MAX_SAFE_INTEGER, consumedUnits: 1 }];
  for (const field of ["allocatedUnits", "reservedUnits", "consumedUnits"]) {
    for (const value of [-1, 0.5, Infinity, 2 ** 53, null, "1"]) invalid.push({ [field]: value });
  }
  for (const patch of invalid) {
    await assert.rejects(new LeaveBalance({ ...identity, allocatedUnits: 5, ...patch }).validate());
  }
});

test("legacy employees, independent eligibility and internal version", async () => {
  const base = { userId, employeeCode: "TEST", firstName: "Test", lastName: "Employee" };
  const row = new Employee(base);
  await row.validate();
  assert.equal(row.leaveStartDate, null);
  assert.equal(row.leaveCoordinationVersion, 0);
  for (const leaveStartDate of ["2000-02-29", "2099-01-01"]) {
    const eligible = new Employee({ ...base, leaveStartDate, attendanceStartDate: startDate });
    await eligible.validate();
    assert.notEqual(+eligible.leaveStartDate, +eligible.attendanceStartDate);
  }
  for (const leaveStartDate of ["2026-02-29", new Date(1), new Date(NaN), "2026-12-24T00:00:00Z"]) {
    await assert.rejects(new Employee({ ...base, leaveStartDate }).validate());
  }
  for (const leaveCoordinationVersion of [-1, 0.5, null, 2 ** 53, "0"]) {
    await assert.rejects(new Employee({ ...base, leaveCoordinationVersion }).validate());
  }
});
