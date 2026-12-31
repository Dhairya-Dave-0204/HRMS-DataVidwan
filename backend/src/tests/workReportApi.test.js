import test, { before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { once, EventEmitter } from "node:events";
import { randomBytes } from "node:crypto";
import { fixture, id } from "./leaveFixture.js";
import { DailyWorkReport as Report } from "#src/modules/workReports/models/dailyWorkReport.model";
import { Role } from "#src/modules/roles/models/role.model";
import { User } from "#src/modules/users/models/user.model";
import { Session } from "#src/modules/auth/models/session.model";
import { PERMISSIONS as P } from "#src/constants/permissions";
import { initialize } from "#src/scripts/initWorkReports";
import { storageReady } from "#src/modules/workReports/storage";
import { parseInput } from "#src/modules/workReports/validation";

process.env.NODE_ENV = "test";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused";
process.env.DWR_ROLLOUT_DATE = "2027-01-01";
process.env.JWT_ACCESS_SECRET = randomBytes(64).toString("hex");
const { default: app } = await import("#src/app");
const { generateAccessToken } =
  await import("#src/modules/auth/utils/accessToken");
const sessionId = id(),
  day = "2027-01-04";
let server;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
});
after(() => {
  server.closeAllConnections();
  server.close();
});
function metadata() {
  const state = { exists: false, indexes: [], writes: 0 };
  const collection = {
    listIndexes: () => ({ toArray: async () => state.indexes }),
    createIndex: async (key, options) => {
      if (state.fail) throw Object.assign(new Error(), { code: 11000 });
      state.writes++;
      state.indexes.push({
        key,
        name: Object.entries(key).flat().join("_"),
        ...options,
      });
    },
  };
  return Object.assign(state, {
    databaseName: "isolated",
    listCollections: () => ({
      next: async () => (state.exists ? { type: "collection" } : null),
    }),
    createCollection: async () => {
      state.exists = true;
      state.writes++;
    },
    collection: () => collection,
  });
}
const init = (db, dryRun) => initialize(db, { dryRun }, () => {});
test("dry-run, apply, repeated apply, partial duplicate failure and conflicting identity", async () => {
  const db = metadata();
  assert.equal((await init(db, true)).missing.length, 2);
  assert.equal(db.writes, 0);
  db.fail = true;
  await assert.rejects(init(db, false), /Duplicate/);
  assert.equal(db.exists, true);
  db.fail = false;
  db.indexes.push({ name: "unrelated", key: { other: 1 } });
  assert.ok((await init(db, false)).ready);
  assert.ok((await init(db, false)).ready);
  assert.equal(db.writes, 3);
  db.indexes[1].unique = false;
  await assert.rejects(init(db, false), /Conflicting/);
  assert.equal(db.indexes[0].name, "unrelated");
});
test("readiness recovers after failed inspection and invalidates on disconnect or database change", async () => {
  const db = metadata(),
    conn = Object.assign(new EventEmitter(), { db, readyState: 1 });
  assert.equal(await storageReady(conn), false);
  await init(db, false);
  assert.equal(await storageReady(conn), true);
  db.indexes.pop();
  conn.emit("disconnected");
  assert.equal(await storageReady(conn), false);
  conn.db = {
    listCollections() {
      throw Error("offline");
    },
  };
  assert.equal(await storageReady(conn), false);
});
test("allowlisted section, date and version boundaries", () => {
  const valid = { reportDate: day };
  for (const extra of [
    "employeeId",
    "status",
    "submittedAt",
    "managerFeedback",
    "__v",
    "version",
    "$set",
    "leaveCoordinationVersion",
  ])
    assert.throws(() => parseInput("create", { ...valid, [extra]: 1 }));
  for (const body of [
    null,
    [],
    {},
    1,
    { reportDate: "2027-02-30" },
    { ...valid, pendingWork: null },
    { ...valid, pendingWork: "x".repeat(2001) },
  ])
    assert.throws(() => parseInput("create", body));
  for (const version of [null, undefined, -1, 0.1, "0", 2 ** 53])
    assert.throws(() => parseInput("submit", { version }));
  assert.throws(() => parseInput("update", { version: 0 }));
  assert.throws(() => parseInput("submit", { version: 0, pendingWork: "hi" }));
  assert.equal(
    parseInput("update", { version: 0, pendingWork: " x " }).sections
      .pendingWork,
    "x",
  );
  assert.equal(
    parseInput("create", { ...valid, pendingWork: "x".repeat(2000) }).sections
      .pendingWork.length,
    2000,
  );
});

const originalDb = Report.db.db;
afterEach(() => {
  Report.db._readyState = 0;
  Report.db.db = originalDb;
});
async function setup(t) {
  const db = fixture(t),
    meta = metadata(),
    roleId = id();
  await init(meta, false);
  const connection = Report.db;
  connection.db = meta;
  connection._readyState = 1;
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(day + "T04:30:00Z") });
  db.reports = [];
  db.employee.joiningDate = new Date("2026-01-01");
  db.permissions = Object.values(P);
  db.mock(User, "findOne", () => ({
    _id: db.userId,
    status: "ACTIVE",
    roles: [roleId],
  }));
  db.mock(Session, "findOne", () => ({ _id: sessionId, userId: db.userId }));
  db.mock(Role, "find", () => ({
    toArray: async () => [
      { _id: roleId, name: "EMPLOYEE", permissions: db.permissions },
    ],
  }));
  const matches = (r, f) =>
    r.employeeId.equals(f.employeeId) &&
    (!f._id || r._id.equals(f._id)) &&
    (!f.reportDate || +r.reportDate === +f.reportDate);
  db.mock(
    Report,
    "findOne",
    (f) => db.currentState().reports.find((r) => matches(r, f)) ?? null,
  );
  db.mock(Report, "insertOne", async (r) => {
    if (db.insertError) throw db.insertError;
    if (
      db
        .currentState()
        .reports.some((other) =>
          matches(other, {
            employeeId: r.employeeId,
            reportDate: r.reportDate,
          }),
        )
    )
      throw Object.assign(Error(), {
        code: 11000,
        keyPattern: { employeeId: 1, reportDate: -1 },
      });
    db.currentState().reports.push({ ...r });
    return { insertedId: r._id };
  });
  db.mock(Report, "findOneAndUpdate", (f, u) => {
    const rows = db.currentState().reports;
    const i = rows.findIndex(
      (r) => matches(r, f) && r.status === f.status && r.__v === f.__v,
    );
    if (i < 0) return null;
    return (rows[i] = { ...rows[i], ...u.$set, __v: rows[i].__v + u.$inc.__v });
  });
  db.call = async (
    method,
    path,
    status,
    body,
    token = generateAccessToken({ userId: db.userId, sessionId }),
  ) => {
    const response = await fetch(
      "http://127.0.0.1:" +
        server.address().port +
        "/api/v1/work-reports" +
        path,
      {
        signal: AbortSignal.timeout(5000),
        method,
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      },
    );
    const result = await response.json();

    assert.equal(response.status, status, result.message);
    assert.equal(response.headers.get("cache-control"), "no-store");
    return result;
  };
  db.metadata = meta;
  return db;
}
test("owned HTTP lifecycle, duplicate identity, empty submission, active clock and stale versions", async (t) => {
  const db = await setup(t);
  assert.equal((await db.call("GET", "/today", 200)).data.canCreateDraft, true);
  const created = (await db.call("POST", "", 201, { reportDate: day })).data
    .report;
  const path = "/" + created.id;
  assert.equal(created.version, 0);
  await db.call("POST", "", 409, { reportDate: day });
  await db.call("POST", path + "/submit", 400, { version: 0 });
  const updated = (
    await db.call("PATCH", path, 200, { completedTasks: " done ", version: 0 })
  ).data.report;
  assert.equal(updated.completedTasks, "done");
  assert.equal(updated.version, 1);
  await db.call("PATCH", path, 409, { version: 0, challenges: "late" });
  db.attendance.push({
    employeeId: db.employeeId,
    date: new Date(day),
    clockInAt: new Date(),
  });
  assert.equal(
    (await db.call("GET", "/today", 200)).data.canSubmitIndependently,
    false,
  );
  await db.call("POST", path + "/submit", 409, { version: 1 });
  db.attendance[0].clockOutAt = new Date();
  const report = (await db.call("POST", path + "/submit", 200, { version: 1 }))
    .data.report;
  assert.equal(report.version, 2);
  assert.equal(report.status, "SUBMITTED");
  assert.doesNotMatch(
    JSON.stringify(report),
    /employeeId|__v|_id|Coordination|reviewedBy/,
  );
  await db.call("POST", path + "/submit", 409, { version: 2 });
  db.holidays.push({ date: new Date(day) });
  assert.equal((await db.call("GET", "/today", 200)).data.status, "SUBMITTED");
  assert.equal(db.reports.length, 1);
});
test("HTTP ownership, permissions, auth, calendar and rollback", async (t) => {
  const db = await setup(t);
  await db.call("GET", "/today", 401, undefined, "invalid");
  await db.call("PATCH", "/bad", 400, { version: 0 });
  await db.call("PATCH", "/" + id(), 404, { version: 0, challenges: "x" });
  for (const date of ["2027-01-05", "2027-01-03", "2026-12-30"])
    await db.call("POST", "", 409, { reportDate: date });
  db.permissions = [P.WORK_REPORT_READ_OWN];
  assert.equal(
    (await db.call("GET", "/today", 200)).data.canCreateDraft,
    false,
  );
  await db.call("POST", "", 403, { reportDate: day });
  db.permissions = Object.values(P);
  db.beforeCommit = Object.assign(Error(), { code: 251 });
  await db.call("POST", "", 503, { reportDate: day });
  assert.equal(db.employee.leaveCoordinationVersion, 3);
  assert.equal(db.reports.length, 0);
  db.beforeCommit = null;
  db.retry = () => db.holidays.push({ date: new Date(day) });
  db.attempts = 0;
  await db.call("POST", "", 409, { reportDate: day });
  assert.equal(db.reports.length, 0);
});

import { LEAVE_CONFIG } from "#src/config/leave";
import { parseMode } from "#src/scripts/provisionWorkReportPermissions";
const { env } = await import("#src/config/environment");

function leave(db, slot, status = "APPROVED", isPaid = true) {
  const date = new Date(day),
    units = slot === "FULL_DAY" ? 2 : 1;
  return {
    employeeId: db.employeeId,
    startDate: date,
    endDate: date,
    year: 2027,
    status,
    leaveType: isPaid ? "CASUAL" : "UNPAID",
    durationType: slot,
    totalUnits: units,
    policySnapshot: { ...LEAVE_CONFIG, isPaid },
    chargeableDates: [{ date, durationType: slot, units }],
  };
}
for (const [label, rows, days] of [
  ["full", [["FULL_DAY"]], 1],
  ["first", [["FIRST_HALF"]], 0.5],
  ["second", [["SECOND_HALF"]], 0.5],
  ["opposite", [["SECOND_HALF"], ["FIRST_HALF"]], 1],
  ["mixed", [["FIRST_HALF"], ["SECOND_HALF", "APPROVED", false]], 1],
  ["pending opposite", [["SECOND_HALF"], ["FIRST_HALF", "PENDING"]], 0.5],
  [
    "inactive",
    [
      ["FULL_DAY", "PENDING"],
      ["FULL_DAY", "REJECTED"],
      ["FULL_DAY", "CANCELLED"],
    ],
    0,
  ],
])
  test("changed leave coverage on existing draft: " + label, async (t) => {
    const db = await setup(t);
    const report = (
      await db.call("POST", "", 201, {
        reportDate: day,
        ongoingActivities: "work",
      })
    ).data.report;
    db.requests = rows.map((parts) => leave(db, ...parts));
    const today = (await db.call("GET", "/today", 200)).data;
    assert.equal(today.status, "DRAFT");
    assert.equal(today.approvedLeaveCoverage.days, days);
    assert.equal(today.canUpdateDraft, days < 1);
    await db.call("POST", "/" + report.id + "/submit", days === 1 ? 409 : 200, {
      version: 0,
    });
  });

for (const winner of [
  "clock-in",
  "leave approval",
  "draft update",
  "submission",
  "joining date",
])
  test("transaction retry sees committed " + winner, async (t) => {
    const db = await setup(t);
    const report = (
      await db.call("POST", "", 201, { reportDate: day, pendingWork: "work" })
    ).data.report;
    db.attempts = 0;
    db.retry = () => {
      if (winner === "clock-in")
        db.attendance.push({
          employeeId: db.employeeId,
          date: new Date(day),
          clockInAt: new Date(),
        });
      if (winner === "leave approval") db.requests.push(leave(db, "FULL_DAY"));
      if (winner === "draft update")
        db.reports[0] = { ...db.reports[0], __v: 1 };
      if (winner === "submission")
        db.reports[0] = {
          ...db.reports[0],
          status: "SUBMITTED",
          submittedAt: new Date(),
          __v: 1,
        };
      if (winner === "joining date")
        db.employee.joiningDate = new Date("2028-01-01");
    };
    await db.call("POST", "/" + report.id + "/submit", 409, { version: 0 });
    assert.equal(db.attempts, 2);
    assert.equal(db.reports.length, 1);
    assert.equal(db.employee.leaveCoordinationVersion, 4);
  });

test("eligibility, permission flags, readiness and ownership are independent", async (t) => {
  const db = await setup(t);
  const read = async () => (await db.call("GET", "/today", 200)).data;
  const rollout = env.DWR_ROLLOUT_DATE;
  try {
    env.DWR_ROLLOUT_DATE = null;
    assert.equal((await read()).unavailableReason, "DWR_NOT_CONFIGURED");
  } finally {
    env.DWR_ROLLOUT_DATE = rollout;
  }
  db.employee.joiningDate = null;
  assert.equal((await read()).unavailableReason, "DWR_JOINING_DATE_MISSING");
  db.employee.joiningDate = new Date("2028-01-01");
  assert.equal((await read()).unavailableReason, "DWR_ELIGIBILITY_NOT_STARTED");
  db.employee.joiningDate = "bad";
  await db.call("GET", "/today", 500);
  db.employee.joiningDate = new Date(day);
  db.metadata.indexes = [];
  Report.db.emit("disconnected");
  assert.equal((await read()).unavailableReason, "DWR_STORAGE_NOT_READY");
  await db.call("POST", "", 503, { reportDate: day });
  await init(db.metadata, false);
  const r = (await db.call("POST", "", 201, { reportDate: day })).data.report;
  db.permissions = [P.WORK_REPORT_READ_OWN];
  const flags = await read();
  assert.equal(flags.canSubmitIndependently, false);
  assert.equal(flags.canUpdateDraft, false);
  await db.call("PATCH", "/" + r.id, 403, { version: 0, challenges: "a" });
  await db.call("POST", "/" + r.id + "/submit", 403, { version: 0 });
  db.permissions = Object.values(P);
  db.reports[0].employeeId = id();
  await db.call("PATCH", "/" + r.id, 404, { version: 0, challenges: "a" });
  await db.call("POST", "/" + r.id + "/submit", 404, { version: 0 });
  db.employee = null;
  await db.call("GET", "/today", 404);
});
test("failed commit preserves prior version and content for both guarded mutations", async (t) => {
  const db = await setup(t);
  const r = (
    await db.call("POST", "", 201, { reportDate: day, challenges: "original" })
  ).data.report;
  db.beforeCommit = Object.assign(Error(), {
    hasErrorLabel: (label) => label === "UnknownTransactionCommitResult",
  });
  await db.call("PATCH", "/" + r.id, 503, {
    version: 0,
    challenges: "replacement",
  });
  await db.call("POST", "/" + r.id + "/submit", 503, { version: 0 });
  assert.equal(db.reports[0].__v, 0);
  assert.equal(db.reports[0].status, "DRAFT");
  assert.equal(db.reports[0].challenges, "original");
  assert.equal(db.attempts, 3);
  assert.equal(db.ended, 3);
});
test("historical incomplete attendance stays unchanged on independent submission", async (t) => {
  const db = await setup(t),
    historical = "2027-01-01";
  db.attendance.push({
    employeeId: db.employeeId,
    date: new Date(historical),
    clockInAt: new Date(historical + "T04:30:00Z"),
  });
  const r = (
    await db.call("POST", "", 201, {
      reportDate: historical,
      completedTasks: "done",
    })
  ).data.report;
  const submitted = (
    await db.call("POST", "/" + r.id + "/submit", 200, { version: 0 })
  ).data.report;
  assert.equal(submitted.reportDate, historical);
  assert.equal(submitted.submittedAt, new Date().toISOString());
  assert.equal(db.attendance[0].clockOutAt, undefined);
});
test("strict CLI and incompatible storage definitions", async () => {
  for (const args of [
    [],
    ["--force"],
    ["--apply", "--dry-run"],
    ["--apply", "--apply"],
  ])
    assert.throws(() => parseMode(args));
  for (const change of [
    { key: { reportDate: -1, employeeId: 1 } },
    { key: { employeeId: 1, reportDate: 1 } },
    { sparse: true },
    { hidden: true },
    { partialFilterExpression: { status: "DRAFT" } },
    { collation: { locale: "en" } },
  ]) {
    const db = metadata();
    await init(db, false);
    Object.assign(db.indexes[0], change);
    await assert.rejects(init(db, false), /Conflicting/);
    assert.equal(db.writes, 3);
  }
});

test("only the daily identity duplicate is a report conflict", async (t) => {
  const db = await setup(t);
  for (const [keyPattern, status] of [
    [{ employeeId: 1, reportDate: -1 }, 409],
    [{ _id: 1 }, 500],
  ]) {
    db.insertError = Object.assign(Error(), { code: 11000, keyPattern });
    const result = await db.call("POST", "", status, { reportDate: day });
    if (status === 409) assert.equal(result.message, "DWR_ALREADY_EXISTS");
  }
  assert.equal(db.reports.length, 0);
});
test("two same-version updates and update versus submission resolve against the winning write", async (t) => {
  const db = await setup(t);
  const r = (
    await db.call("POST", "", 201, { reportDate: day, challenges: "first" })
  ).data.report;
  for (const winner of ["DRAFT", "SUBMITTED"]) {
    db.attempts = 0;
    const expected = db.reports[0].__v;
    db.retry = () => {
      db.reports[0] = {
        ...db.reports[0],
        __v: expected + 1,
        status: winner,
        challenges: "winner",
      };
    };
    await db.call("PATCH", "/" + r.id, 409, {
      challenges: "loser",
      version: expected,
    });
    assert.equal(db.reports[0].challenges, "winner");
  }
});
test("legacy coordination, exhausted counters and unsupported topology", async (t) => {
  const db = await setup(t);
  delete db.employee.leaveCoordinationVersion;
  const r = (
    await db.call("POST", "", 201, { reportDate: day, challenges: "work" })
  ).data.report;
  assert.equal(db.employee.leaveCoordinationVersion, 1);
  for (const invalid of [-1, Number.MAX_SAFE_INTEGER]) {
    db.employee.leaveCoordinationVersion = invalid;
    await db.call("PATCH", "/" + r.id, 500, {
      version: 0,
      challenges: "other",
    });
  }
  db.employee.leaveCoordinationVersion = 1;
  db.reports[0].__v = Number.MAX_SAFE_INTEGER;
  await db.call("POST", "/" + r.id + "/submit", 409, {
    version: Number.MAX_SAFE_INTEGER,
  });
  db.unsupported = true;
  await db.call("POST", "/" + r.id + "/submit", 503, { version: 0 });
  assert.equal(db.reports[0].status, "DRAFT");
});
test("active session permits drafts and draft editing, submitted evidence survives later clock-in", async (t) => {
  const db = await setup(t);
  const session = {
    employeeId: db.employeeId,
    date: new Date(day),
    clockInAt: new Date(),
  };
  db.attendance.push(session);
  const r = (
    await db.call("POST", "", 201, {
      reportDate: day,
      completedTasks: "initial",
    })
  ).data.report;
  await db.call("PATCH", "/" + r.id, 200, {
    version: 0,
    completedTasks: "",
    challenges: "new",
  });
  db.attendance = [];
  await db.call("POST", "/" + r.id + "/submit", 200, { version: 1 });
  db.attendance.push(session);
  const evidence = (await db.call("GET", "/today", 200)).data;
  assert.equal(evidence.status, "SUBMITTED");
  assert.equal(evidence.report.completedTasks, "");
  assert.equal(evidence.attendanceStatus, "CLOCKED_IN");
  assert.equal(evidence.canSubmitIndependently, false);
});
