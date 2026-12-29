import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { PERMISSIONS, PERMISSION_VALUES } from "#src/constants/permissions";
import { SYSTEM_ROLE_DEFINITIONS } from "#src/constants/roles";
import { options, withDatabase } from "#src/scripts/leaveCli";
import { parseArgs as eligibilityArgs, migrate as migrateEligibility } from "#src/scripts/migrateLeaveEligibility";
import { migrate as migratePermission } from "#src/scripts/migrateLeavePermission";
import { parseArgs, provision } from "#src/scripts/provisionLeaveBalances";
import { ensureIndexes } from "#src/scripts/initLeave";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";

const quiet = () => {};
const employeeId = new mongoose.Types.ObjectId();
const date = new Date("2026-12-24");
const year = 2026;
const dryRun = true;
const eligible = { _id: employeeId, leaveStartDate: date };

test("strict date, year, Employee ObjectId and switch parsing", () => {
  for (const parse of [eligibilityArgs, parseArgs, options]) {
    for (const args of [["--dry-run", "--dry-run"], ["--dry-run=true"], ["--unknown"]]) {
      assert.throws(() => parse(args));
    }
  }
  const flag = "--date=2026-12-24";
  for (const args of [[], ["--date=2026-02-29"], [flag, flag], ["--date=01/01/2026"]]) {
    assert.throws(() => eligibilityArgs(args));
  }
  assert.deepEqual(eligibilityArgs([flag, "--dry-run"]), { date, dryRun });
  const id = "--employee-id=" + employeeId;
  for (const args of [[], ["--year=0999"], ["--year=10000"], ["--year=2e03"], ["--year=2026 "],
    ["--year=2026", "--year=2027"], ["--year=2026", id, id], ["--year=2026", "--employee-id=EMP1"]]) {
    assert.throws(() => parseArgs(args));
  }
  assert.deepEqual(parseArgs([id, "--year=2026", "--dry-run"]), { year, employeeId, dryRun });
  assert.equal(parseArgs(["--year=1000"]).year, 1000);
  assert.equal(parseArgs(["--year=9999"]).year, 9999);
});

test("client cleanup after connect or operation failure", async () => {
  for (const fails of [true, false]) {
    let closed = 0;
    const client = {
      async connect() { if (fails) throw new Error("connection"); },
      db: () => ({}), close: () => closed++,
    };
    await assert.rejects(withDatabase(client, () => { throw new Error("operation"); }),
      fails ? /connection/ : /operation/);
    assert.equal(closed, 1);
  }
});

test("eligibility migration preserves non-null dates and unrelated employee data", async () => {
  const rows = [{ attendanceStartDate: date }, { leaveStartDate: null }, eligible, { leaveStartDate: "invalid" }];
  let writes = 0;
  const employees = {
    find: () => rows,
    updateMany(filter, update) {
      writes++;
      assert.deepEqual(filter, { $expr: { $in: [{ $type: "$leaveStartDate" }, ["missing", "null"]] } });
      assert.deepEqual(Object.keys(update.$set), ["leaveStartDate"]);
      const pending = rows.filter((row) => row.leaveStartDate == null);
      for (const row of pending) Object.assign(row, update.$set);
      return { matchedCount: pending.length, modifiedCount: pending.length };
    },
  };
  const db = { collection: () => employees };
  assert.deepEqual(await migrateEligibility(db, { date, dryRun }, quiet),
    { pending: 2, configured: 1, invalid: 1 });
  assert.equal(writes, 0);
  const rollout = new Date("2026-01-01");
  await migrateEligibility(db, { date: rollout }, quiet);
  await migrateEligibility(db, { date }, quiet);
  assert.deepEqual(rows.map((row) => row.leaveStartDate), [rollout, rollout, date, "invalid"]);
  assert.equal(rows[0].attendanceStartDate, date);
  employees.find = () => [{ leaveStartDate: null }];
  employees.updateMany = () => ({ matchedCount: 1, modifiedCount: 0 });
  await assert.rejects(migrateEligibility(db, { date }, quiet), /verification/);
});

test("system Employee gets one cancellation permission and retains all existing grants", async () => {
  const permission = PERMISSIONS.LEAVE_CANCEL_OWN;
  assert.equal(permission, "leave:cancel:own");
  assert.ok(PERMISSION_VALUES.includes(permission));
  const defaults = SYSTEM_ROLE_DEFINITIONS.EMPLOYEE.permissions;
  for (const value of ["leave:read:own", "leave:create:own", "attendance:read:own",
    "attendance:create:own", "holiday:read:all", "profile:update:own", permission]) {
    assert.ok(defaults.includes(value));
  }
  const permissions = defaults.filter((value) => value !== permission);
  let writes = 0;
  const roles = {
    findOne: (query) => {
      assert.equal(query.name, "EMPLOYEE");
      assert.equal(query.isSystemRole, true);
      if (query.permissions && !permissions.includes(query.permissions)) return null;
      return { _id: "employee-role", permissions };
    },
    updateOne(query, update) {
      writes++;
      assert.deepEqual(query, { name: "EMPLOYEE", isSystemRole: true, _id: "employee-role" });
      assert.deepEqual(update, { $addToSet: { permissions: permission } });
      const added = !permissions.includes(permission);
      if (added) permissions.push(permission);
      return { matchedCount: 1, modifiedCount: Number(added) };
    },
  };
  const db = { collection: () => roles };
  await migratePermission(db, { dryRun }, quiet);
  assert.equal(writes, 0);
  await migratePermission(db, {}, quiet);
  await migratePermission(db, {}, quiet);
  assert.deepEqual([...permissions].sort(), [...defaults].sort());
  roles.findOne = () => null;
  await assert.rejects(migratePermission(db, {}, quiet), /not found/);
});

// The in-memory draft models a rollback for script tests, not MongoDB's isolation guarantees.
function fixture(people = [eligible]) {
  const state = { rows: [], indexes: [], sessions: 0, closed: 0, writes: 0 };
  const employees = {
    find: (filter) => people.filter((row) => !filter._id || filter._id.equals(row._id)),
    findOne: (filter) => employees.find(filter)[0],
  };
  const balances = {
    createIndex(key, opts) { state.indexes.push({ key, ...opts }); },
    listIndexes: () => ({ toArray: () => state.indexes }),
    find: ({ employeeId, year }, { session }) => ({
      toArray: () => (session?.draft ?? state.rows).filter((row) =>
        row.employeeId.equals(employeeId) && row.year === year),
    }),
    insertMany(rows, { session }) {
      assert.ok(session?.draft);
      assert.ok(state.indexes.some((index) => index.unique));
      state.writes++;
      session.draft.push(...rows);
      state.onInsert?.(session);
    },
  };
  state.db = {
    command: () => ({ setName: "mock", logicalSessionTimeoutMinutes: 30, maxWireVersion: 17 }),
    collection: (name) => name === "employees" ? employees : balances,
    client: {
      startSession() {
        state.sessions++;
        return {
          async withTransaction(work) {
            this.draft = [...state.rows];
            const result = await work();
            state.rows = this.draft;
            return result;
          },
          endSession() { state.closed++; },
        };
      },
    },
  };
  state.run = (opts = {}) => provision(state.db, { year, ...opts }, quiet);
  return state;
}

test("dry run skips absent, invalid and future eligibility without creating resources", async () => {
  const mock = fixture([eligible, {}, { leaveStartDate: new Date(1) },
    { leaveStartDate: new Date("2027-01-01") }].map((row) => ({ _id: new mongoose.Types.ObjectId(), ...row })));
  const result = await mock.run({ dryRun });
  assert.deepEqual([result.examined, result.eligible, result.skipped, result.missing], [4, 1, 3, 3]);
  assert.deepEqual([result.unconfigured, result.futureEligibility, result.invalidEligibility], [1, 1, 1]);
  assert.deepEqual([mock.writes, mock.sessions, mock.indexes.length], [0, 0, 0]);
  assert.equal((await mock.run({ dryRun, employeeId })).examined, 1);
  await assert.rejects(mock.run({ employeeId: new mongoose.Types.ObjectId() }), /not found/);
  const future = fixture([{ _id: employeeId, leaveStartDate: new Date("2027-01-01") }]);
  assert.equal((await future.run({ employeeId })).futureEligibility, 1);
  assert.equal(future.writes, 0);
});

test("partial-year eligibility gets full annual units and repeated provisioning is insert-only", async () => {
  const mock = fixture();
  assert.equal((await mock.run()).created, 3);
  assert.deepEqual(mock.rows.map((row) =>
    [row.leaveType, row.allocatedUnits, row.reservedUnits, row.consumedUnits]),
  [["CASUAL", 20, 0, 0], ["SICK", 10, 0, 0], ["EARNED", 10, 0, 0]]);
  assert.equal((await mock.run()).created, 0);
  assert.equal(mock.writes, 1);
  assert.equal(mock.closed, mock.sessions);
});

function existing() {
  return { employeeId, year, leaveType: "CASUAL", allocatedUnits: 13,
    reservedUnits: 3, consumedUnits: 4, createdAt: date, updatedAt: date };
}

test("partial balance set preserves custom counters, allocation and timestamps", async () => {
  const mock = fixture();
  mock.rows.push(existing());
  const preview = await mock.run({ dryRun });
  assert.deepEqual([preview.preserved, preview.missing, preview.discrepancies], [1, 2, 1]);
  const result = await mock.run();
  assert.deepEqual([result.created, result.preserved, result.discrepancies, result.verified], [2, 1, 1, 1]);
  assert.deepEqual(mock.rows[0], existing());
});

test("invalid existing balances are reported and left untouched", async () => {
  const mock = fixture();
  mock.rows.push({ ...existing(), consumedUnits: 11 });
  assert.equal((await mock.run({ dryRun })).integrityIssues, 1);
  await assert.rejects(mock.run(), /integrity/);
  assert.equal(mock.writes, 0);
});

test("unsupported transactions and incompatible indexes stop before inserts", async () => {
  const standalone = fixture();
  standalone.db.command = () => ({});
  await assert.rejects(standalone.run(), /transaction/);
  assert.equal(standalone.indexes.length, 0);
  const incompatible = fixture();
  incompatible.db.collection("leavebalances").listIndexes = () => ({ toArray: () => [] });
  await assert.rejects(incompatible.run(), /Index verification/);
  assert.equal(incompatible.writes, 0);
  const requests = fixture();
  await ensureIndexes(requests.db, LeaveRequest);
  assert.equal(requests.indexes.length, 2);
});

test("an incomplete verification aborts all inserts for that employee", async () => {
  const mock = fixture();
  mock.onInsert = (session) => session.draft.pop();
  await assert.rejects(mock.run(), /verification failed/);
  assert.deepEqual(mock.rows, []);
  assert.equal(mock.closed, mock.sessions);
});

test("transaction errors and unrelated duplicate keys propagate without a partial insert", async () => {
  for (const code of [11000, 123]) {
    const mock = fixture();
    mock.onInsert = () => { throw Object.assign(new Error("rollback"), { code, keyPattern: { _id: 1 } }); };
    await assert.rejects(mock.run(), /rollback/);
    assert.deepEqual(mock.rows, []);
    assert.equal(mock.writes, 1);
    assert.equal(mock.closed, mock.sessions);
  }
});

test("competing balance identity causes a fresh transaction and re-read", async () => {
  const mock = fixture();
  mock.onInsert = () => {
    mock.onInsert = null;
    mock.rows.push(existing());
    throw Object.assign(new Error("duplicate"), {
      code: 11000, keyPattern: { employeeId: 1, year: 1, leaveType: 1 },
    });
  };
  const result = await mock.run();
  assert.deepEqual([result.created, result.preserved, mock.rows.length], [2, 1, 3]);
  assert.deepEqual(mock.rows[0], existing());
  assert.equal(mock.sessions, mock.closed);
});
