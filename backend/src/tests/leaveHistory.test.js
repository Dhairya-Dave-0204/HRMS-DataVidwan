import test from "node:test";
import assert from "node:assert/strict";
import { fixture, payload, now, id } from "./leaveFixture.js";
import { parseQuery, parseApplication } from "#src/modules/leaves/validators/leave.validator";
import { submitLeave } from "#src/modules/leaves/services/leave.service";
import { annualBalances, leaveHistory, requestDetails } from "#src/modules/leaves/services/leaveHistory.service";

test("strict calendar years and organization New Year", () => {
  for (const history of [true, false]) {
    assert.equal(parseQuery({}, history, new Date("2026-12-31T18:30Z")).year, 2027);
    for (const year of ["1000", "9999"]) assert.equal(parseQuery({ year }, history).year, Number(year));
    for (const year of ["", "-1000", "+2027", "0202", "10000", "2026.0", [], {}, ["2027"]]) {
      assert.throws(() => parseQuery({ year }, history), { statusCode: 400 });
    }
  }
  assert.throws(() => parseQuery({ page: "1" }, false), { statusCode: 400 });
});

test("strict filters and pagination", () => {
  const defaults = parseQuery({}, true, now);
  assert.deepEqual(defaults, { year: 2026, page: 1, limit: 20, status: undefined, leaveType: undefined });
  for (const query of [{ status: "pending" }, { leaveType: "sick" }, { page: "1.2" }, { limit: "101" },
    { page: "0" }, { limit: "-1" }, { page: "9007199254740991" }, { page: "9007199254740992" },
    { "page[]": "1" }, { userId: "x" }, { status: ["PENDING"] }, { status: "" }]) {
    assert.throws(() => parseQuery(query, true), { statusCode: 400 });
  }
  assert.equal(parseQuery({ limit: "100" }, true).limit, 100);
});

test("one annual query, historical allocation, null partial totals, unpaid and eligibility", async t => {
  const db = fixture(t);
  db.employee.leaveStartDate = null;
  const read = () => annualBalances(db.userId, { year: 2024 });
  const empty = await read();
  assert.equal(db.year, 2024);
  assert.deepEqual(db.calls, ["Employee.findOne", "LeaveBalance.find"]);
  assert.deepEqual(empty.eligibility, { isConfigured: false, leaveStartDate: null });
  assert.deepEqual(empty.balances.map(r => r.isProvisioned), [false, false, false, null]);
  assert.ok(empty.balances.every(r => r.availableDays === null));
  db.rows = [{ ...db.balance, leaveType: "CASUAL" }];
  const partial = await read();
  assert.equal(partial.balances[0].availableDays, 5);
  assert.deepEqual(partial.summary, { isFullyProvisioned: false, totalAllocatedDays: null,
    totalReservedDays: null, totalConsumedDays: null, totalAvailableDays: null });
  db.rows.push(...["EARNED", "SICK"].map(leaveType => ({ ...db.balance, leaveType })));
  const full = await read();
  assert.deepEqual(full.balances.map(r => r.leaveType), ["CASUAL", "SICK", "EARNED", "UNPAID"]);
  assert.deepEqual(full.summary, { isFullyProvisioned: true, totalAllocatedDays: 24,
    totalReservedDays: 3, totalConsumedDays: 6, totalAvailableDays: 15 });
  db.rows.push(db.rows[0]);
  await assert.rejects(read(), { statusCode: 500 });
  db.rows.pop();
  for (const allocatedUnits of [-1, 2.5, 5, 2 ** 53, Number.MAX_SAFE_INTEGER]) {
    db.rows[0].allocatedUnits = allocatedUnits;
    await assert.rejects(read(), { statusCode: 500 });
  }
  assert.equal(db.attempts, 0);
});

test("stored year, ownership, compact history, historical details and empty pages", async t => {
  const db = fixture(t);
  await submitLeave(db.userId, parseApplication(payload), now);
  const row = db.requests[0];
  row.createdAt = now;
  row.policySnapshot.isPaid = false;
  db.employee.leaveStartDate = new Date("2030-01-01");
  const other = { ...row, _id: id(), employeeId: id() };
  db.requests.push(other, { ...row, _id: id(), status: "REJECTED" });
  const read = query => leaveHistory(db.userId, parseQuery({ year: "2027", ...query }, true));
  const result = await read({ leaveType: "CASUAL", status: "PENDING" });
  assert.equal(result.requests.length, 1);
  assert.equal(result.requests[0].isPaid, false);
  assert.doesNotMatch(JSON.stringify(result), /chargeableDates|reviewRemarks|employeeId|policySnapshot/);
  assert.equal((await read({ leaveType: "SICK" })).pagination.totalPages, 0);
  assert.equal((await read({ year: "2026" })).requests.length, 0);
  const last = await read({ page: "3", limit: "1" });
  assert.equal(last.pagination.totalPages, 2);
  assert.deepEqual(last.requests, []);
  db.holidays = [{ date: row.startDate }];
  const detail = await requestDetails(db.userId, row._id);
  assert.equal(detail.request.chargeableDates.length, 3);
  assert.equal(detail.request.reviewRemarks, null);
  for (const key of [other._id, id()]) await assert.rejects(requestDetails(db.userId, key), { statusCode: 404 });
  db.employee = null;
  await assert.rejects(read({}), { statusCode: 404 });
  await assert.rejects(annualBalances(db.userId, { year: 2027 }), { statusCode: 404 });
  await assert.rejects(requestDetails(db.userId, row._id), { statusCode: 404 });
});

test("one missing type and half-day counters with future eligibility", async t => {
  const db = fixture(t);
  db.rows = ["SICK", "EARNED"].map(leaveType => ({ ...db.balance, leaveType, reservedUnits: 1 }));
  const result = await annualBalances(db.userId, { year: 2026 });
  assert.equal(result.eligibility.leaveStartDate, "2027-01-04");
  assert.equal(result.summary.totalAllocatedDays, null);
  assert.equal(result.balances[1].reservedDays, 0.5);
  assert.equal(result.balances[1].availableDays, 5.5);
});

test("all status and type filters, historical half-day detail and remarks", async t => {
  const db = fixture(t);
  await submitLeave(db.userId, parseApplication({ ...payload, endDate: payload.startDate,
    durationType: "FIRST_HALF" }), now);
  const [row] = db.requests;
  db.requests = [];
  delete db.employee.leaveStartDate;
  for (const status of ["PENDING", "APPROVED", "CANCELLED", "REJECTED"]) {
    for (const leaveType of ["CASUAL", "EARNED", "SICK", "UNPAID"]) {
      const reviewRemarks = status === "REJECTED" ? "Schedule conflict" : null;
      db.requests.push({ ...row, _id: id(), leaveType, status, reviewRemarks, reviewedBy: id() });
      const { requests } = await leaveHistory(db.userId, { year: 2027, status, leaveType, page: 1, limit: 20 });
      assert.equal(requests.length, 1);
      const { request } = await requestDetails(db.userId, requests[0].id);
      assert.equal(request.status, status);
      assert.equal(request.leaveType, leaveType);
      assert.equal(request.totalDays, 0.5);
      assert.equal(request.reviewRemarks, reviewRemarks);
      assert.ok(!("reviewedBy" in request));
    }
  }
  assert.equal(db.attempts, 1);
});
