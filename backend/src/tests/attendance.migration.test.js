import test from "node:test";
import assert from "node:assert/strict";
import { parseArgs, migrate } from "#src/scripts/migrateAttendanceStartDate";

test("migration requires exactly one explicit valid date", () => {
  for (const args of [
    [], ["--dry-run"], ["--date=2024-01-01", "--date=2024-01-02"],
    ["--date=2024-01-01", "--force"], ["--date=2024-01-01", "--dry-run", "--dry-run"],
  ]) assert.throws(() => parseArgs(args));
  for (const date of ["", "0999-01-01", "2027-02-29", "2026-04-31", "2026-13-01",
    "2026-01-00", "2026-1-1", "2026-01-01Z", "2026-01-01T00:00:00Z"]) {
    assert.throws(() => parseArgs(["--date=" + date]));
  }
});

test("migration leap date and dry-run flag", () => {
  const options = parseArgs(["--dry-run", "--date=2024-02-29"]);
  assert.equal(options.date.toISOString(), "2024-02-29T00:00:00.000Z");
  assert.equal(options.dryRun, true);
});

function fixture() {
  const rows = [{}, { attendanceStartDate: null }, { attendanceStartDate: new Date("2020-01-01") }];
  const pending = (row) => row.attendanceStartDate == null;
  const collection = {
    countDocuments: async (filter) => filter.$expr ? rows.filter(pending).length : rows.length,
    updateMany: async (filter, update) => {
      assert.deepEqual(filter, { $expr: { $in: [{ $type: "$attendanceStartDate" }, ["missing", "null"]] } });
      assert.deepEqual(update, { $set: { attendanceStartDate: new Date("2024-02-29") } });
      const targets = rows.filter(pending);
      for (const row of targets) Object.assign(row, update.$set);
      return { matchedCount: targets.length, modifiedCount: targets.length };
    },
  };
  const db = {
    connectDB: async () => {},
    disconnectDB: async () => { db.closed++; },
    closed: 0,
    employees: () => collection,
  };
  return { rows, collection, db };
}

const quiet = () => {};
const options = parseArgs(["--date=2024-02-29"]);

test("dry run only counts and disconnects", async () => {
  const { db, collection } = fixture();
  collection.updateMany = () => assert.fail("Unexpected write");
  const messages = [];
  await migrate({ ...options, dryRun: true }, db, (...args) => messages.push(args));
  assert.deepEqual(messages[0][2], { pending: 2, configured: 1 });
  assert.equal(db.closed, 1);
});

test("missing and null dates are set once, including reruns with a new date", async () => {
  const { rows, db } = fixture();
  await migrate(options, db, quiet);
  await migrate(options, db, quiet);
  await migrate(parseArgs(["--date=2028-01-01"]), db, quiet);
  assert.equal(db.closed, 3);
  assert.deepEqual(rows.map((row) => row.attendanceStartDate), [options.date, options.date, new Date("2020-01-01")]);
});

test("database errors and verification failures always trigger cleanup", async () => {
  for (const operation of ["connectDB", "countDocuments", "updateMany", "verification"]) {
    const { db, collection } = fixture();
    if (operation === "verification") {
      collection.updateMany = async () => ({ matchedCount: 2, modifiedCount: 0 });
    } else {
      const target = operation === "connectDB" ? db : collection;
      target[operation] = async () => { throw new Error("simulated failure"); };
    }
    await assert.rejects(migrate(options, db, quiet));
    assert.equal(db.closed, 1);
  }
});
