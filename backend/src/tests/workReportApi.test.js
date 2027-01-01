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
const { env } = await import("#src/config/environment");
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
  // Static imports can initialize config before the isolated test environment is assigned.
  const originalRollout = env.DWR_ROLLOUT_DATE;
  const originalFlag = env.DWR_REQUIRE_ON_CLOCK_OUT;
  env.DWR_ROLLOUT_DATE = new Date(process.env.DWR_ROLLOUT_DATE);
  env.DWR_REQUIRE_ON_CLOCK_OUT = false;
  t.after(() => {
    env.DWR_ROLLOUT_DATE = originalRollout;
    env.DWR_REQUIRE_ON_CLOCK_OUT = originalFlag;
  });
  const db = fixture(t),
    meta = metadata(),
    roleId = id();
  await init(meta, false);
  const connection = Report.db;
  connection.db = meta;
  connection._readyState = 1;
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(day + "T04:30:00Z") });
  db.reports = [];
  db.reviewer = { _id: id(), status: "ACTIVE" };
  db.employee.joiningDate = new Date("2026-01-01");
  db.permissions = Object.values(P);
  db.mock(User, "findOne", (filter, options) =>
    options.session
      ? db.reviewer &&
        db.reviewer._id.equals(filter._id) &&
        db.reviewer.status === filter.status
        ? db.reviewer
        : null
      : {
          _id: db.userId,
          status: "ACTIVE",
          roles: [roleId],
        },
  );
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
  const selected = (f) =>
    db.reports.filter(
      (r) =>
        r.employeeId.equals(f.employeeId) &&
        r.reportDate >= f.reportDate.$gte &&
        r.reportDate < f.reportDate.$lt &&
        (!f.status || f.status === r.status),
    );
  db.mock(Report, "countDocuments", (f) => {
    if (db.readFailure) throw db.readFailure;
    return selected(f).length;
  });
  db.mock(Report, "find", (f, options) => {
    assert.deepEqual(options.sort, { reportDate: -1 });
    assert.deepEqual(
      Object.keys(options.projection).sort(),
      "_id reportDate status __v submittedAt createdAt updatedAt managerFeedback.reviewedAt"
        .split(" ")
        .sort(),
    );
    const skip = options.skip ?? 0;
    return {
      toArray: async () =>
        selected(f)
          .sort((a, b) => b.reportDate - a.reportDate)
          .slice(skip, skip + options.limit),
    };
  });
  db.mock(Report, "insertOne", async (r) => {
    if (db.insertError) throw db.insertError;
    if (
      db.currentState().reports.some((other) =>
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
    if (Object.hasOwn(f, "managerFeedback")) {
      assert.equal(f.managerFeedback, null);
      assert.deepEqual(Object.keys(u.$set).sort(), [
        "managerFeedback",
        "updatedAt",
      ]);
    }
    if (f.reportDate) {
      assert.equal(f.status, "DRAFT");
      assert.ok(f.employeeId.equals(db.employeeId));
      assert.equal(+f.reportDate, +new Date(day));
      assert.ok(f._id);
      assert.equal(u.$inc.__v, 1);
    }
    const rows = db.currentState().reports;
    const i = rows.findIndex(
      (r) => matches(r, f) && r.status === f.status && r.__v === f.__v,
    );
    if (
      i < 0 ||
      db.reportMiss ||
      db.miss ||
      (Object.hasOwn(f, "managerFeedback") && rows[i].managerFeedback)
    )
      return null;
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
        "/api/v1/" +
        (path.startsWith("attendance/") ? "" : "work-reports") +
        path,
      {
        signal: AbortSignal.timeout(5000),
        method,
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + token,
        },
        body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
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

import { historyQuery } from "#src/modules/workReports/history";
import { recordInitialManagerFeedback as feedback } from "#src/modules/workReports/feedback";
import {
  leaveTransaction,
  resolveEmployee,
} from "#src/modules/leaves/services/leaveTransaction";

function stored(db, date = day, status = "DRAFT") {
  const instant = new Date(date + "T04:00:00Z");
  const row = {
    _id: id(),
    employeeId: db.employeeId,
    reportDate: new Date(date),
    status,
    completedTasks: "private content",
    ongoingActivities: "reading",
    pendingWork: "docs",
    challenges: "",
    managerFeedback: null,
    submittedAt: status === "SUBMITTED" ? instant : null,
    createdAt: instant,
    updatedAt: instant,
    __v: 1,
  };
  db.reports.push(row);
  return row;
}
function review(db, overrides = {}) {
  return feedback({
    reportId: db.reports[0]._id,
    employeeId: db.employeeId,
    reviewerUserId: db.reviewer._id,
    remarks: " Good ",
    ...overrides,
  });
}

test("canonical filter boundaries across organization midnight, leap year and supported extremes", () => {
  const now = new Date("2026-12-31T18:30:00Z");
  assert.equal(historyQuery({}, now).year, 2027);
  assert.equal(historyQuery({}, new Date(+now - 1)).year, 2026);
  for (const [year, month, start, end] of [
    ["1000", undefined, "1000-01-01", "1001-01-01"],
    ["9999", "12", "9999-12-01", "+010000-01-01"],
    ["2028", "02", "2028-02-01", "2028-03-01"],
    ["2027", "1", "2027-01-01", "2027-02-01"],
    ["2027", "12", "2027-12-01", "2028-01-01"],
  ]) {
    const query = historyQuery(month ? { year, month } : { year }, now);
    assert.equal(+query.reportDate.$gte, +new Date(start));
    assert.equal(+query.reportDate.$lt, +new Date(end));
  }
  assert.equal(historyQuery({ limit: "100", page: "4" }, now).offset, 300);
  for (const value of [[], {}, null, 1])
    assert.throws(() => historyQuery({ month: value }, now));
});
test("history and detail reject unsupported query shapes and unauthorized requests", async (t) => {
  const db = await setup(t);
  for (const path of ["", "/" + id()]) {
    await db.call("GET", path, 401, undefined, "bad");
    db.permissions = [];
    await db.call("GET", path, 403);
    db.permissions = [P.WORK_REPORT_READ_OWN];
    await db.call("GET", path + "?employeeId=x", 400);
  }
  for (const q of [
    "year=",
    "year=0999",
    "year=10000",
    "year=2e03",
    "year=2027&year=2027",
    "month=13",
    "month=0",
    "month=1.1",
    "month[]=1",
    "month[x]=1",
    "status=draft",
    "status=MISSING",
    "status=SUBMITTED&status=DRAFT",
    "page=0",
    "page=-1",
    "page=9007199254740991",
    "limit=101",
    "limit=1.5",
    "limit=0",
    "userId=x",
    "$where=1",
  ])
    await db.call("GET", "?" + q, 400);
  await db.call("GET", "/invalid", 400);
  await db.call("GET", "/today", 200);
  await db.call("POST", "/" + id() + "/feedback", 404);
});
test("owned history uses bounded filters, count, date order and private summary", async (t) => {
  const db = await setup(t);
  const r = stored(db, day, "SUBMITTED");
  r.managerFeedback = {
    reviewedBy: id(),
    remarks: "private feedback",
    reviewedAt: new Date(),
  };
  stored(db, "2027-01-01");
  stored(db, "2027-02-01");
  stored(db, "2026-12-31");
  stored(db, "2027-01-03").employeeId = id();
  const get = async (q) => (await db.call("GET", q, 200)).data;
  const data = await get("");
  assert.equal(data.year, 2027);
  assert.equal(data.status, null);
  assert.equal(data.month, null);
  assert.deepEqual(
    data.reports.map((r) => r.reportDate),
    ["2027-02-01", day, "2027-01-01"],
  );
  assert.equal(data.reports[2].submittedAt, null);
  assert.doesNotMatch(
    JSON.stringify(data),
    /private|reviewedBy|employeeId|__v|_id|completedTasks|pendingWork|ongoingActivities|challenges|Coordination/,
  );
  const filtered = await get("?year=2027&month=01&status=SUBMITTED");
  assert.equal(filtered.reports[0].id, String(r._id));
  assert.equal(filtered.reports[0].hasManagerFeedback, true);
  assert.equal(filtered.reports.length, 1);
  assert.deepEqual((await get("?month=1&page=3&limit=1")).pagination, {
    page: 3,
    limit: 1,
    totalReports: 2,
    totalPages: 2,
  });
  assert.equal((await get("?limit=1&page=2")).reports[0].reportDate, day);
  assert.equal((await get("?year=2000")).pagination.totalPages, 0);
  assert.equal((await get("?page=99")).reports.length, 0);
  assert.equal(db.attempts, 0);
  assert.ok(
    db.calls.every((c) =>
      /^(Employee|DailyWorkReport|Role|User|Session)\./.test(c),
    ),
  );
});
test("details preserve expired drafts, ownership and integrity", async (t) => {
  const db = await setup(t),
    r = stored(db, "2026-12-01");
  const path = "/" + r._id;
  db.employee.joiningDate = null;
  const read = async () => (await db.call("GET", path, 200)).data;
  assert.equal(
    (await read()).availability.unavailableReason,
    "DWR_JOINING_DATE_MISSING",
  );
  db.employee.joiningDate = new Date("2026-01-01");
  const rollout = env.DWR_ROLLOUT_DATE;
  try {
    env.DWR_ROLLOUT_DATE = null;
    assert.equal((await read()).availability.canUpdateDraft, false);
    env.DWR_ROLLOUT_DATE = new Date("2026-01-01");
    const expired = await read();
    assert.equal(
      expired.availability.unavailableReason,
      "DWR_HISTORICAL_WINDOW_EXCEEDED",
    );
    assert.equal(expired.report.status, "DRAFT");
    assert.equal(expired.report.managerFeedback, null);
  } finally {
    env.DWR_ROLLOUT_DATE = rollout;
  }
  r.__v = -1;
  await db.call("GET", path, 500);
  r.__v = 1;
  r.employeeId = id();
  assert.deepEqual(
    await db.call("GET", path, 404),
    await db.call("GET", "/" + id(), 404),
  );
  db.employee = null;
  await db.call("GET", path, 404);
  await db.call("GET", "", 404);
  assert.equal(db.attempts, 0);
});
test("draft actions reflect current calendar, coverage, Attendance, permissions and optional failure", async (t) => {
  const db = await setup(t),
    r = stored(db);
  const read = async () =>
    (await db.call("GET", "/" + r._id, 200)).data.availability;
  assert.equal((await read()).canSubmitIndependently, true);
  db.attendance.push({
    employeeId: db.employeeId,
    date: new Date(day),
    clockInAt: new Date(),
  });
  assert.equal((await read()).canUpdateDraft, true);
  assert.equal((await read()).canSubmitIndependently, false);
  db.attendance[0].clockOutAt = new Date();
  assert.equal((await read()).canSubmitIndependently, true);
  db.permissions = [P.WORK_REPORT_READ_OWN];
  assert.equal((await read()).canUpdateDraft, false);
  assert.equal((await read()).canSubmitIndependently, false);
  db.permissions = Object.values(P);
  db.holidays.push({ date: new Date(day) });
  assert.equal((await read()).unavailableReason, "DWR_HOLIDAY");
  db.holidays = [];
  db.requests = [leave(db, "FIRST_HALF")];
  assert.equal((await read()).canUpdateDraft, true);
  db.requests.push(leave(db, "SECOND_HALF"));
  assert.equal((await read()).canUpdateDraft, false);
  db.requests = [];
  db.attendance[0].clockInAt = "invalid";
  assert.equal(
    (await read()).unavailableReason,
    "DWR_AVAILABILITY_UNAVAILABLE",
  );
  db.attendance = [];
  db.metadata.indexes = [];
  Report.db.emit("disconnected");
  assert.equal((await read()).unavailableReason, "DWR_STORAGE_NOT_READY");
  assert.equal(db.attempts, 0);
});
test("incomplete past session, weekly off and changed joining date", async (t) => {
  const db = await setup(t),
    r = stored(db, "2027-01-01");
  const read = async () =>
    (await db.call("GET", "/" + r._id, 200)).data.availability;
  db.attendance.push({
    employeeId: db.employeeId,
    date: r.reportDate,
    clockInAt: new Date("2027-01-01T05:00Z"),
  });
  assert.equal((await read()).canSubmitIndependently, true);
  r.reportDate = new Date("2027-01-03");
  assert.equal((await read()).unavailableReason, "DWR_WEEKLY_OFF");
  db.employee.joiningDate = new Date("2028-01-01");
  assert.equal((await read()).canUpdateDraft, false);
});

test("one-time feedback preserves historical content and increments public revision with private reviewer", async (t) => {
  const db = await setup(t);
  db.review = true;
  const row = stored(db, "2024-02-29", "SUBMITTED");
  const original = { ...row };
  const result = await review(db, {
    remarks: "  " + "x".repeat(500) + "  ",
    reviewedAt: new Date(0),
  });
  assert.equal(result.report.version, 2);
  assert.deepEqual(result.report.managerFeedback, {
    remarks: "x".repeat(500),
    reviewedAt: new Date().toISOString(),
  });
  for (const key of Object.keys(original).filter(
    (k) => !["updatedAt", "__v", "managerFeedback"].includes(k),
  ))
    assert.deepEqual(db.reports[0][key], original[key]);
  assert.ok(db.reports[0].managerFeedback.reviewedBy.equals(db.reviewer._id));
  await assert.rejects(review(db), /DWR_FEEDBACK_ALREADY_EXISTS/);
  db.review = false;
  const data = (await db.call("GET", "/" + row._id, 200)).data;
  assert.deepEqual(data.report, result.report);
  assert.equal(data.availability.canUpdateDraft, false);
  assert.equal(data.availability.canSubmitIndependently, false);
  assert.doesNotMatch(JSON.stringify(data), /reviewedBy|employeeId|__v|_id/);
  assert.equal(
    (await db.call("GET", "?year=2024", 200)).data.reports[0]
      .hasManagerFeedback,
    true,
  );
  assert.equal(db.calls.filter((c) => c === "Holiday.findOne").length, 0);
});
test("explicit scope, reviewer integrity, submission metadata and remarks required", async (t) => {
  const db = await setup(t);
  db.review = true;
  const row = stored(db);
  for (const remarks of ["", "  ", 1, null, [], {}, "x".repeat(501)])
    await assert.rejects(review(db, { remarks }), /DWR_INVALID_FEEDBACK/);
  await assert.rejects(
    review(db, { reviewerUserId: "bad" }),
    /DWR_INVALID_FEEDBACK/,
  );
  await assert.rejects(review(db, { reportId: id() }), { statusCode: 404 });
  await assert.rejects(
    review(db, { reviewerUserId: id() }),
    /DWR_REVIEWER_NOT_FOUND/,
  );
  db.reviewer.status = "INACTIVE";
  await assert.rejects(review(db), /DWR_REVIEWER_NOT_FOUND/);
  db.reviewer.status = "ACTIVE";
  await assert.rejects(review(db), /DWR_FEEDBACK_REQUIRES_SUBMITTED_REPORT/);
  row.status = "SUBMITTED";
  await assert.rejects(review(db), { statusCode: 500 });
  row.submittedAt = new Date(+new Date() + 1000);
  await assert.rejects(review(db), /DWR_INVALID_FEEDBACK/);
  row.submittedAt = new Date();
  row.__v = Number.MAX_SAFE_INTEGER;
  await assert.rejects(review(db), /DWR_VERSION_CONFLICT/);
  row.__v = 1;
  row.employeeId = id();
  await assert.rejects(review(db), { statusCode: 404 });
  assert.equal(row.managerFeedback, null);
});
test("feedback race, conditional miss and abort preserve the original or winning review", async (t) => {
  const db = await setup(t);
  db.review = true;
  const row = stored(db, day, "SUBMITTED");
  db.miss = true;
  await assert.rejects(review(db), /DWR_VERSION_CONFLICT/);
  db.miss = false;
  db.beforeCommit = Error("abort");
  await assert.rejects(review(db), { statusCode: 500 });
  assert.equal(db.reports[0].managerFeedback, null);
  assert.equal(db.reports[0].__v, 1);
  db.beforeCommit = null;
  db.attempts = 0;
  db.retry = () => {
    db.reports[0] = {
      ...row,
      __v: 2,
      managerFeedback: {
        remarks: "winner",
        reviewedBy: id(),
        reviewedAt: new Date(),
      },
    };
  };
  await assert.rejects(review(db), /DWR_FEEDBACK_ALREADY_EXISTS/);
  assert.equal(db.reports[0].managerFeedback.remarks, "winner");
  assert.equal(db.reports[0].__v, 2);
});
test("supplied coordinated session is reused and readiness fails closed", async (t) => {
  const db = await setup(t);
  db.review = true;
  stored(db, day, "SUBMITTED");
  await leaveTransaction(async (session) => {
    await resolveEmployee({ _id: db.employeeId }, session);
    return review(db, { session });
  });
  assert.equal(db.attempts, 1);
  assert.equal(db.ended, 1);
  db.metadata.indexes = [];
  Report.db.emit("disconnected");
  await assert.rejects(review(db), { statusCode: 503 });
  assert.equal(db.attempts, 1);
});

test("detail reflects opposite permissions separately and matches today's public serializer", async (t) => {
  const db = await setup(t),
    r = stored(db);
  const get = async () => (await db.call("GET", "/" + r._id, 200)).data;
  for (const [permission, edit, submit] of [
    [P.WORK_REPORT_SUBMIT_OWN, false, true],
    [P.WORK_REPORT_UPDATE_OWN, true, false],
  ]) {
    db.permissions = [P.WORK_REPORT_READ_OWN, permission];
    const detail = await get();
    const today = (await db.call("GET", "/today", 200)).data;
    assert.deepEqual(detail.report, today.report);
    assert.equal(detail.availability.canUpdateDraft, edit);
    assert.equal(detail.availability.canSubmitIndependently, submit);
  }
  db.employee.joiningDate = undefined;
  assert.equal((await get()).availability.canUpdateDraft, false);
  db.employee.joiningDate = new Date("2026-01-01");
  r.reportDate = new Date("2027-01-05");
  assert.equal((await get()).availability.unavailableReason, "DWR_FUTURE_DATE");
  r.completedTasks = { bad: true };
  await db.call("GET", "/" + r._id, 500);
});

test("historical query failures stay errors and metadata failures preserve stored evidence", async (t) => {
  const db = await setup(t),
    r = stored(db);
  db.metadata.listCollections = () => {
    throw Error("metadata");
  };
  const data = (await db.call("GET", "/" + r._id, 200)).data;
  assert.equal(data.report.id, String(r._id));
  assert.equal(data.availability.canUpdateDraft, false);
  assert.equal(
    (await db.call("GET", "?status=DRAFT", 200)).data.reports.length,
    1,
  );
  db.readFailure = Object.assign(Error("redacted"), {
    name: "MongoNetworkError",
  });
  const failed = await db.call("GET", "", 503);
  assert.doesNotMatch(JSON.stringify(failed), /redacted/);
});

test("actual HTTP feedback privacy and today's static route after independent submission", async (t) => {
  const db = await setup(t);
  const r = (
    await db.call("POST", "", 201, { reportDate: day, completedTasks: "done" })
  ).data.report;
  await db.call("POST", "/" + r.id + "/submit", 200, { version: 0 });
  db.review = true;
  await review(db);
  db.review = false;
  const today = (await db.call("GET", "/today", 200)).data;
  const detail = (await db.call("GET", "/" + r.id, 200)).data;
  assert.deepEqual(today.report, detail.report);
  assert.equal(today.report.version, 2);
  assert.deepEqual(Object.keys(today.report.managerFeedback).sort(), [
    "remarks",
    "reviewedAt",
  ]);
  assert.doesNotMatch(JSON.stringify(today), /reviewedBy|employeeId|__v|_id/);
});
test("review targets explicit owner, rejects invalid transaction and ignores supplied timestamps", async (t) => {
  const db = await setup(t);
  db.review = true;
  stored(db, day, "SUBMITTED");
  await assert.rejects(
    review(db, { session: { inTransaction: () => false } }),
    /DWR_TRANSACTION_REQUIRED/,
  );
  await assert.rejects(review(db, { employeeId: "bad" }), { statusCode: 400 });
  await assert.rejects(review(db, { reportId: "bad" }), { statusCode: 400 });
  await assert.rejects(review(db, { reviewerUserId: null }), {
    statusCode: 400,
  });
  db.employee = null;
  await assert.rejects(review(db), { statusCode: 404 });
});

test("individual actions use the same three-calendar-day limit across years", async (t) => {
  const db = await setup(t),
    row = stored(db, "2027-01-01");
  db.employee.joiningDate = new Date("2026-01-01");
  const data = async () => (await db.call("GET", "/" + row._id, 200)).data;
  const rollout = env.DWR_ROLLOUT_DATE;
  try {
    env.DWR_ROLLOUT_DATE = new Date("2026-01-01");
    assert.equal((await data()).availability.canUpdateDraft, true);
    row.reportDate = new Date("2026-12-31");
    assert.equal(
      (await data()).availability.unavailableReason,
      "DWR_HISTORICAL_WINDOW_EXCEEDED",
    );
  } finally {
    env.DWR_ROLLOUT_DATE = rollout;
  }
});
test("feedback cannot precede submission or advance an exhausted public version", async (t) => {
  const db = await setup(t);
  db.review = true;
  const row = stored(db, day, "SUBMITTED");
  row.submittedAt = new Date(Date.now() + 1);
  await assert.rejects(review(db), /DWR_INVALID_FEEDBACK/);
  row.submittedAt = new Date();
  row.__v = Number.MAX_SAFE_INTEGER;
  await assert.rejects(review(db), /DWR_VERSION_CONFLICT/);
  assert.equal(row.managerFeedback, null);
  assert.equal(db.calls.includes("DailyWorkReport.findOneAndUpdate"), false);
});
test("owned details and list stay read-only after eligibility changes and with no matching documents", async (t) => {
  const db = await setup(t);
  const empty = (await db.call("GET", "", 200)).data;
  assert.deepEqual(empty.pagination, {
    page: 1,
    limit: 20,
    totalReports: 0,
    totalPages: 0,
  });
  assert.deepEqual(empty.reports, []);
  const r = stored(db, day, "SUBMITTED");
  db.employee.joiningDate = null;
  db.holidays.push({ date: r.reportDate });
  db.requests.push(leave(db, "FULL_DAY"));
  const detail = (await db.call("GET", "/" + r._id, 200)).data;
  assert.equal(detail.availability.unavailableReason, "DWR_ALREADY_SUBMITTED");
  assert.equal(detail.report.version, 1);
  assert.equal(db.attempts, 0);
  assert.equal(db.reports.length, 1);
  assert.equal(db.calls.includes("Holiday.findOne"), false);
});
test("an explicit employee scope cannot redirect a review to someone else's report", async (t) => {
  const db = await setup(t);
  db.review = true;
  const row = stored(db, day, "SUBMITTED");
  row.employeeId = id();
  await assert.rejects(review(db), { statusCode: 404 });
  assert.equal(db.reports[0].managerFeedback, null);
  assert.equal(db.employee.leaveCoordinationVersion, 3);
});

import { clockOutEnforcement } from "#src/config/workReport";
import { REPORT_SECTIONS } from "#src/config/workReport";
import { parseClockOutReport } from "#src/modules/workReports/validation";

test("reporting enforcement accepts exact booleans only", () => {
  assert.equal(clockOutEnforcement(undefined), false);
  assert.equal(clockOutEnforcement("false"), false);
  assert.equal(clockOutEnforcement("true"), true);
  for (const value of ["", "FALSE", " true", "yes", "1", 1, true, null])
    assert.throws(() => clockOutEnforcement(value));
});
const finalBody = (row = null, value = "done") => ({
  workReport: {
    reportId: row ? String(row._id) : null,
    expectedVersion: row?.__v ?? null,
    ...Object.fromEntries(REPORT_SECTIONS.map((key) => [key, value])),
  },
});
const reference = (row) => ({
  workReport: { reportId: String(row._id), expectedVersion: row.__v },
});
async function reporting(t, enabled = true) {
  const db = await setup(t);
  db.employee.attendanceStartDate = new Date("2026-01-01");
  env.DWR_REQUIRE_ON_CLOCK_OUT = enabled;
  db.open = (status = 201) => db.call("POST", "attendance/clock-in", status);
  db.close = (status = 200, body) =>
    db.call("POST", "attendance/clock-out", status, body);
  db.today = async () => (await db.call("GET", "attendance/today", 200)).data;
  return db;
}
test("mandatory clock-in fails closed on incomplete configuration and grants", async (t) => {
  const db = await reporting(t);
  for (const date of [null, new Date(NaN), "bad"]) {
    db.employee.joiningDate = date;
    await db.open(409);
  }
  db.employee.joiningDate = new Date(day);
  const configured = env.DWR_ROLLOUT_DATE;
  env.DWR_ROLLOUT_DATE = null;
  await db.open(409);
  env.DWR_ROLLOUT_DATE = configured;
  for (const permission of [
    P.ATTENDANCE_CREATE_OWN,
    P.WORK_REPORT_READ_OWN,
    P.WORK_REPORT_CREATE_OWN,
    P.WORK_REPORT_UPDATE_OWN,
    P.WORK_REPORT_SUBMIT_OWN,
  ]) {
    db.permissions = Object.values(P).filter((key) => key !== permission);
    await db.open(403);
  }
  db.permissions = Object.values(P);
  db.metadata.indexes = [];
  Report.db.emit("disconnected");
  await db.open(503);
  assert.equal(db.attendance.length, 0);
  assert.equal(db.employee.leaveCoordinationVersion, 3);
  db.employee.joiningDate = new Date("2027-01-05");
  await db.open();
  assert.equal(db.attendance[0].requiresWorkReport, false);
  await db.close(409, finalBody());
  await db.close(200, {});
  assert.equal(db.reports.length, 0);
});
test("clock-out schema rejects privileged fields, partial content and malformed expectations", async (t) => {
  const db = await reporting(t);
  const input = finalBody().workReport;
  for (const bad of [
    null,
    1,
    [],
    {},
    true,
    "s",
    { ...input, reportId: String(id()) },
    { ...input, expectedVersion: 0 },
    { ...input, reportId: "x", expectedVersion: 0 },
    ...[-1, 0.5, 2 ** 53, "0"].map((expectedVersion) => ({
      ...input,
      reportId: String(id()),
      expectedVersion,
    })),
    ...[
      "status",
      "employeeId",
      "userId",
      "clockOutAt",
      "workingDurationSeconds",
      "classification",
      "managerFeedback",
      "reviewedBy",
      "submittedAt",
      "requiresWorkReport",
      "reportDate",
      "extra",
      "$set",
    ].map((k) => ({ ...input, [k]: 1 })),
    ...[null, [], true, 100, {}, "x".repeat(2001)].map((value) => ({
      ...input,
      completedTasks: value,
    })),
    finalBody(null, "  ").workReport,
  ]) {
    assert.throws(() => parseClockOutReport(bad), { statusCode: 400 });
  }
  for (const body of [
    { workReport: null },
    { workReport: [] },
    { ...finalBody(), date: day },
    { workReport: { ...input, challenges: undefined } },
  ])
    await db.close(400, body);
  const oversized = finalBody(null, "X".repeat(16384));
  assert.ok(jsonBytes(oversized) > 64 * 1024);
  await db.close(413, oversized);
  assert.equal(db.attempts, 0);
});
test("combined creation at section limit, server timestamps, read-only reconciliation and repeat conflict", async (t) => {
  const db = await reporting(t);
  await db.open();
  assert.equal(db.attendance[0].requiresWorkReport, true);
  const state = await db.today();
  assert.equal(state.workReport.requiredForClockOut, true);
  assert.equal(state.workReport.reportId, null);
  assert.equal(
    (await db.call("GET", "/today", 200)).data.requiresClockOutSubmission,
    true,
  );
  assert.equal(db.attempts, 1);
  await db.close(409);
  const body = finalBody(null, "a".repeat(2000));
  assert.ok(Buffer.byteLength(JSON.stringify(body)) < 16384);
  t.mock.timers.tick(25200000);
  const data = (await db.close(200, body)).data;
  assert.equal(data.workReport.operation, "CREATED_AND_SUBMITTED");
  assert.equal(data.workReport.report.version, 0);
  assert.equal(data.workReport.report.submittedAt, data.attendance.clockOutAt);
  assert.equal(data.attendance.classification, "PRESENT");
  assert.equal(db.reports.length, 1);
  assert.equal(db.reports[0].status, "SUBMITTED");
  assert.equal(+db.reports[0].submittedAt, +db.attendance[0].clockOutAt);
  assert.doesNotMatch(
    JSON.stringify(data),
    /completedTasks|reviewedBy|__v|_id|employeeId|Coordination/,
  );
  assert.equal((await db.today()).workReport.status, "SUBMITTED");
  assert.equal(
    (await db.call("GET", "/" + data.workReport.report.id, 200)).data.report
      .version,
    0,
  );
  await db.close(409, body);
  assert.equal(db.reports.length, 1);
});
test("persisted requirement survives disabled rollout, changed employee, holiday and approved leave", async (t) => {
  const db = await reporting(t);
  await db.open();
  const row = stored(db);
  const before = +row.createdAt;
  env.DWR_REQUIRE_ON_CLOCK_OUT = false;
  env.DWR_ROLLOUT_DATE = null;
  db.employee.joiningDate = null;
  db.holidays.push({ date: new Date(day) });
  db.requests.push(leave(db, "FULL_DAY"));
  const today = (await db.call("GET", "/today", 200)).data;
  assert.equal(today.canUpdateDraft, false);
  assert.equal(today.requiresClockOutSubmission, true);
  assert.equal((await db.today()).workReport.status, "DRAFT");
  await db.close(409);
  await db.close(409, finalBody());
  await db.close(404, finalBody({ _id: id(), __v: 1 }));
  await db.close(409, finalBody({ ...row, __v: 0 }));
  await db.close(409, reference(row));
  t.mock.timers.tick(10800000);
  const data = (await db.close(200, finalBody(row, " final "))).data;
  assert.equal(data.workReport.operation, "FINALIZED_DRAFT");
  assert.equal(data.attendance.classification, "HALF_DAY");
  assert.equal(db.reports[0].__v, 2);
  assert.equal(+db.reports[0].createdAt, before);
  assert.equal(db.reports[0].completedTasks, "final");
  assert.equal(
    db.reports[0].submittedAt.toISOString(),
    data.attendance.clockOutAt,
  );
  assert.equal(db.reports.length, 1);
});
for (const bodyless of [true, false])
  test(
    "reusing submitted evidence preserves review, version and original time, bodyless=" +
      bodyless,
    async (t) => {
      const db = await reporting(t);
      const r = stored(db, day, "SUBMITTED");
      r.managerFeedback = {
        remarks: "private",
        reviewedAt: new Date(),
        reviewedBy: id(),
      };
      const copy = JSON.stringify(r);
      await db.open();
      await db.close(409, finalBody(r));
      await db.close(409, reference({ ...r, __v: 0 }));
      db.permissions = [P.ATTENDANCE_CREATE_OWN, P.WORK_REPORT_READ_OWN];
      const data = (await db.close(200, bodyless ? undefined : reference(r)))
        .data;
      assert.equal(data.workReport.operation, "ALREADY_SUBMITTED");
      assert.equal(data.workReport.report.version, r.__v);
      assert.equal(
        data.workReport.report.submittedAt,
        r.submittedAt.toISOString(),
      );
      assert.equal(JSON.stringify(db.reports[0]), copy);
      assert.doesNotMatch(JSON.stringify(data), /private|reviewedBy/);
    },
  );

test("unavailable readiness and revoked report access fail closed on required open attendance", async (t) => {
  const db = await reporting(t);
  await db.open();
  db.permissions = [P.ATTENDANCE_CREATE_OWN, P.ATTENDANCE_READ_OWN];
  await db.close(403, finalBody());
  for (const key of [P.WORK_REPORT_CREATE_OWN, P.WORK_REPORT_SUBMIT_OWN]) {
    db.permissions = Object.values(P).filter((value) => value !== key);
    await db.close(403, finalBody());
  }
  db.permissions = Object.values(P);
  db.metadata.indexes = [];
  Report.db.emit("disconnected");
  const today = await db.today();
  assert.equal(today.canClockOut, false);
  assert.equal(today.workReport.status, "UNAVAILABLE");
  assert.equal(today.workReport.requirementSatisfied, false);
  await db.close(503, finalBody());
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.reports.length, 0);
});
test("legacy and disabled sessions ignore subsequent activation and absent indexes", async (t) => {
  const db = await reporting(t, false);
  db.metadata.indexes = [];
  db.employee.joiningDate = null;
  await db.open();
  assert.equal(db.attendance[0].requiresWorkReport, false);
  delete db.attendance[0].requiresWorkReport;
  env.DWR_REQUIRE_ON_CLOCK_OUT = true;
  assert.equal((await db.today()).workReport.requiredForClockOut, false);
  await db.close(409, finalBody());
  const result = await db.close();
  assert.equal(result.data.workReport.operation, "NOT_REQUIRED");
  assert.ok(!db.calls.some((value) => value.startsWith("DailyWorkReport.")));
});
for (const kind of ["insert", "update"])
  test("rollback after " + kind + " and after Attendance write", async (t) => {
    const db = await reporting(t);
    await db.open();
    const draft = kind === "insert" ? null : stored(db);
    const original = JSON.stringify(db.reports);
    const guard = db.employee.leaveCoordinationVersion;
    db.miss = true;
    await db.close(409, finalBody(draft));
    db.miss = false;
    db.beforeCommit = Error("simulated abort");
    await db.close(500, finalBody(draft));
    db.beforeCommit = null;
    db.unsupported = true;
    await db.close(503, finalBody(draft));
    assert.equal(db.attendance[0].clockOutAt, null);
    assert.equal(JSON.stringify(db.reports), original);
    assert.equal(db.employee.leaveCoordinationVersion, guard);
    assert.equal(db.ended, 4);
  });
test("conditional report miss and duplicate insert abort without a second independent write", async (t) => {
  const db = await reporting(t);
  await db.open();
  db.insertError = Object.assign(Error(), {
    code: 11000,
    keyPattern: { employeeId: 1, reportDate: -1 },
  });
  await db.close(409, finalBody());
  db.insertError = null;
  const draft = stored(db);
  db.reportMiss = true;
  await db.close(409, finalBody(draft));
  assert.equal(db.reports[0].status, "DRAFT");
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.calls.includes("Attendance.findOneAndUpdate"), false);
});
for (const rival of ["create", "edit", "clock-out", "feedback", "leave"])
  test("retry rechecks competing " + rival, async (t) => {
    const db = await reporting(t);
    await db.open();
    const row =
      rival === "edit"
        ? stored(db)
        : rival === "feedback"
          ? stored(db, day, "SUBMITTED")
          : null;
    const input = rival === "feedback" ? reference(row) : finalBody(row);
    const instant = new Date();
    db.attempts = 0;
    db.retry = () => {
      if (rival === "create") stored(db);
      if (rival === "edit")
        db.reports[0] = { ...row, __v: 2, completedTasks: "won" };
      if (rival === "clock-out") {
        db.attendance[0] = { ...db.attendance[0], clockOutAt: instant };
        stored(db, day, "SUBMITTED");
      }
      if (rival === "feedback")
        db.reports[0] = {
          ...row,
          __v: 2,
          managerFeedback: {
            reviewedBy: id(),
            reviewedAt: instant,
            remarks: "won",
          },
        };
      if (rival === "leave") db.requests.push(leave(db, "FULL_DAY"));
      t.mock.timers.tick(86400000);
    };
    const result = await db.close(rival === "leave" ? 200 : 409, input);
    assert.equal(db.attempts, 2);
    assert.equal(db.reports.length, 1);
    if (rival === "leave") {
      assert.equal(result.data.attendance.clockOutAt, instant.toISOString());
      assert.equal(result.data.workReport.report.reportDate, day);
      assert.equal(+db.reports[0].submittedAt, +instant);
    } else if (rival !== "clock-out")
      assert.equal(db.attendance[0].clockOutAt, null);
    if (rival === "feedback")
      assert.equal(db.reports[0].managerFeedback.remarks, "won");
    if (rival === "edit") assert.equal(db.reports[0].completedTasks, "won");
  });
test("historical and foreign daily identities cannot satisfy today's requirement", async (t) => {
  const db = await reporting(t);
  await db.open();
  const old = stored(db, "2027-01-01", "SUBMITTED");
  const foreign = stored(db, day, "SUBMITTED");
  foreign.employeeId = id();
  for (const r of [old, foreign, { _id: id(), __v: 0 }])
    await db.close(404, reference(r));
  await db.close(409);
  t.mock.timers.tick(14 * 3600000);
  await db.close(409, finalBody());
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.reports.length, 2);
});
test("ordinary edits stay guarded and a revoked update grant cannot finalize a required draft", async (t) => {
  const db = await reporting(t);
  await db.open();
  const r = stored(db);
  await db.call("POST", "/" + r._id + "/submit", 409, { version: r.__v });
  db.holidays.push({ date: new Date(day) });
  await db.call("PATCH", "/" + r._id, 409, {
    version: r.__v,
    completedTasks: "blocked",
  });
  db.permissions = Object.values(P).filter(
    (key) => key !== P.WORK_REPORT_UPDATE_OWN,
  );
  await db.close(403, finalBody(r));
  assert.equal(db.reports[0].status, "DRAFT");
  assert.equal(db.attendance[0].clockOutAt, null);
});
test("required clock-out at local midnight and disabled legacy configuration", async (t) => {
  const db = await reporting(t);
  await db.open();
  t.mock.timers.setTime(Date.parse(day + "T18:30:00Z"));
  await db.close(409, finalBody());
  assert.equal(db.reports.length, 0);
  assert.equal(db.attendance[0].clockOutAt, null);
});
test("required clock-out with invalid stored evidence rolls back and reports unknown state", async (t) => {
  const db = await reporting(t);
  await db.open();
  const r = stored(db, day, "SUBMITTED");
  r.submittedAt = null;
  assert.equal((await db.today()).workReport.status, "UNAVAILABLE");
  await db.close(500);
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.employee.leaveCoordinationVersion, 4);
});
test("lost commit acknowledgement does not replay the workflow", async (t) => {
  const db = await reporting(t);
  await db.open();
  db.beforeCommit = Object.assign(Error(), {
    hasErrorLabel: (k) => k === "UnknownTransactionCommitResult",
  });
  await db.close(503, finalBody());
  assert.equal(db.attempts, 2);
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.reports.length, 0);
});

test("conditional Attendance failure aborts a persisted draft finalization", async (t) => {
  const db = await reporting(t);
  await db.open();
  const row = stored(db);
  const original = JSON.stringify(row);
  db.attendanceMiss = true;
  await db.close(409, finalBody(row));
  assert.equal(JSON.stringify(db.reports[0]), original);
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.employee.leaveCoordinationVersion, 4);
});
test("coordination and report persistence failures leave both resources untouched", async (t) => {
  const db = await reporting(t);
  await db.open();
  db.failCoordination = true;
  await db.close(500, finalBody());
  db.failCoordination = false;
  db.insertError = Error("simulated insert failure");
  await db.close(500, finalBody());
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.reports.length, 0);
  assert.equal(db.employee.leaveCoordinationVersion, 4);
});
test("workflow reuses a prior standalone submission and rejects standalone after clock-in", async (t) => {
  const db = await reporting(t);
  const draft = (
    await db.call("POST", "", 201, { reportDate: day, challenges: "testing" })
  ).data.report;
  const submitted = (
    await db.call("POST", "/" + draft.id + "/submit", 200, { version: 0 })
  ).data.report;
  await db.open();
  assert.equal((await db.today()).workReport.requirementSatisfied, true);
  assert.equal(
    (await db.call("GET", "/today", 200)).data.requiresClockOutSubmission,
    false,
  );
  t.mock.timers.tick(60000);
  const result = (await db.close()).data;
  assert.equal(result.workReport.report.submittedAt, submitted.submittedAt);
  assert.equal(result.workReport.report.version, submitted.version);
  assert.notEqual(result.attendance.clockOutAt, submitted.submittedAt);
});
test("after clock-out the submitted daily document rejects stale editing and competing draft creation", async (t) => {
  const db = await reporting(t);
  await db.open();
  const r = stored(db);
  await db.close(200, finalBody(r));
  await db.call("PATCH", "/" + r._id, 409, {
    version: r.__v,
    completedTasks: "lost",
  });
  await db.call("POST", "", 409, { reportDate: day });
  assert.equal(db.reports.length, 1);
  assert.equal(db.reports[0].status, "SUBMITTED");
  assert.equal(db.reports[0].__v, 2);
});
test("one coordinated report write precedes one Attendance finalization on the same session", async (t) => {
  const db = await reporting(t);
  await db.open();
  db.calls = [];
  await db.close(200, finalBody());
  const writes = db.calls.filter((call) =>
    /insertOne|findOneAndUpdate/.test(call),
  );
  assert.deepEqual(writes, [
    "Employee.findOneAndUpdate",
    "DailyWorkReport.insertOne",
    "Attendance.findOneAndUpdate",
  ]);
  assert.equal(db.attempts, 2);
  assert.equal(db.employee.leaveCoordinationVersion, 5);
});
test("version ceiling and partial updates cannot finalize an existing draft", async (t) => {
  const db = await reporting(t);
  await db.open();
  const row = stored(db);
  row.__v = Number.MAX_SAFE_INTEGER;
  await db.close(409, finalBody(row));
  await db.close(400, {
    workReport: { ...reference(row).workReport, completedTasks: "partial" },
  });
  assert.equal(db.reports[0].status, "DRAFT");
  assert.equal(db.attendance[0].clockOutAt, null);
});

test("required clock-in before rollout is optional, while date at the rollout is mandatory", async (t) => {
  const db = await reporting(t);
  env.DWR_ROLLOUT_DATE = new Date("2027-01-05");
  await db.open();
  assert.equal(db.attendance[0].requiresWorkReport, false);
  env.DWR_ROLLOUT_DATE = new Date(day);
  await db.close();
  assert.equal(db.reports.length, 0);
});

test("duplicate open and revoked draft submission grants keep the original clock active", async (t) => {
  const db = await reporting(t);
  await db.open();
  await db.open(409);
  const draft = stored(db);
  db.permissions = Object.values(P).filter(
    (key) => key !== P.WORK_REPORT_SUBMIT_OWN,
  );
  await db.close(403, finalBody(draft));
  assert.equal(db.attendance.length, 1);
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.reports[0].__v, 1);
  db.permissions = Object.values(P);
  await db.close(200, finalBody(draft));
  assert.equal(db.reports[0].__v, 2);
});

test("required close preserves policy and rolls back a corrupt cross-field Attendance candidate", async (t) => {
  const db = await reporting(t);
  await db.open();
  const r = db.attendance[0];
  const late = r.isLate;
  r.isLate = !late;
  await db.close(409, finalBody());
  assert.equal(db.reports.length, 0);
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.employee.leaveCoordinationVersion, 4);
  r.isLate = late;
  const policy = { ...r.policySnapshot };
  await db.close(200, finalBody());
  assert.deepEqual(db.attendance[0].policySnapshot, policy);
  assert.equal(db.attendance[0].isLate, late);
});

test("a draft that became submitted cannot be overwritten after the coordinated retry", async (t) => {
  const db = await reporting(t);
  await db.open();
  const draft = stored(db);
  db.attempts = 0;
  db.retry = () => {
    db.reports[0] = {
      ...draft,
      status: "SUBMITTED",
      submittedAt: new Date(),
      __v: 2,
    };
  };
  await db.close(409, finalBody(draft));
  assert.equal(db.reports[0].__v, 2);
  assert.equal(db.reports[0].completedTasks, draft.completedTasks);
  assert.equal(db.attendance[0].clockOutAt, null);
});
test("required session keeps insufficient duration and late arrival under its saved policy", async (t) => {
  const db = await reporting(t);
  t.mock.timers.tick(16 * 60000);
  await db.open();
  t.mock.timers.tick(45 * 60000);
  const result = (await db.close(200, finalBody())).data;
  assert.equal(result.attendance.isLate, true);
  assert.equal(result.attendance.workingDurationSeconds, 2700);
  assert.equal(result.attendance.classification, "INSUFFICIENT_HOURS");
  assert.equal(
    result.attendance.clockOutAt,
    result.workReport.report.submittedAt,
  );
});
test("legacy flag compatibility and immutable requirement on a hydrated session", async (t) => {
  const db = await reporting(t);
  const { Attendance } =
    await import("#src/modules/attendance/models/attendance.model");
  await db.open();
  const doc = Attendance.hydrate(db.attendance[0]);
  doc.requiresWorkReport = false;
  assert.equal(doc.requiresWorkReport, true);
  const legacy = { ...db.attendance[0] };
  delete legacy.requiresWorkReport;
  await Attendance.hydrate(legacy).validate();
  assert.equal(Attendance.hydrate(legacy).requiresWorkReport, undefined);
});

test("enforcement boundary includes the joining day and a session is stable if rollout moves", async (t) => {
  const db = await reporting(t);
  db.employee.joiningDate = new Date(day);
  env.DWR_ROLLOUT_DATE = new Date(day);
  await db.open();
  env.DWR_ROLLOUT_DATE = new Date("2030-01-01");
  db.employee.joiningDate = new Date("2030-01-01");
  const state = await db.today();
  assert.equal(state.workReport.requiredForClockOut, true);
  assert.equal(state.workReport.status, "NOT_STARTED");
  await db.close(409, {});
  await db.close(200, finalBody());
  assert.equal(db.reports.length, 1);
});

test("changed report expectations and UI cancellation leave the clock active until confirmation", async (t) => {
  const db = await reporting(t);
  await db.open();
  const draft = stored(db);
  const prior = db.employee.leaveCoordinationVersion;
  for (let i = 0; i < 2; i++) {
    const state = await db.today();
    assert.equal(state.workReport.reportId, String(draft._id));
    assert.equal(state.workReport.version, draft.__v);
    assert.equal(state.workReport.status, "DRAFT");
    assert.equal(state.canClockOut, true);
    assert.equal(
      (await db.call("GET", "/today", 200)).data.requiresClockOutSubmission,
      true,
    );
  }
  assert.equal(db.employee.leaveCoordinationVersion, prior);
  assert.equal(db.attendance[0].clockOutAt, null);
  db.reports[0] = { ...draft, __v: 2, completedTasks: "updated elsewhere" };
  await db.close(409, finalBody(draft));
  const state = await db.today();
  assert.equal(state.workReport.version, 2);
  await db.close(200, finalBody(db.reports[0]));
  assert.equal(db.reports[0].__v, 3);
});

test("required bodyless clock-out after revoke cannot use reviewed evidence without read access", async (t) => {
  const db = await reporting(t);
  await db.open();
  const evidence = stored(db, day, "SUBMITTED");
  db.permissions = [P.ATTENDANCE_CREATE_OWN, P.ATTENDANCE_READ_OWN];
  await db.close(403);
  assert.equal((await db.today()).workReport.status, "UNAVAILABLE");
  db.permissions = [P.ATTENDANCE_CREATE_OWN, P.WORK_REPORT_READ_OWN];
  await db.close(200, reference(evidence));
  assert.equal(db.reports[0].__v, 1);
});
test("pre-rollout and optional sessions reject supplied submitted references instead of discarding them", async (t) => {
  const db = await reporting(t, false);
  await db.open();
  const r = stored(db, day, "SUBMITTED");
  await db.close(409, reference(r));
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.employee.leaveCoordinationVersion, 4);
  await db.close();
  assert.equal(db.reports[0].__v, 1);
});
test("report insert conflicts from unrelated indexes abort without a false daily conflict", async (t) => {
  const db = await reporting(t);
  await db.open();
  db.insertError = Object.assign(Error("private storage info"), {
    code: 11000,
    keyPattern: { _id: 1 },
  });
  const response = await db.close(500, finalBody());
  assert.doesNotMatch(
    JSON.stringify(response),
    /private storage info|DWR_ALREADY_EXISTS/,
  );
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.reports.length, 0);
});
test("disabled clock-in and ordinary clock-out preserve a valid unrelated draft", async (t) => {
  const db = await reporting(t, false);
  await db.open();
  const row = stored(db);
  const original = JSON.stringify(row);
  db.metadata.indexes = [];
  Report.db.emit("disconnected");
  await db.close();
  assert.equal(JSON.stringify(db.reports[0]), original);
  assert.equal(
    db.calls.filter((c) => c.startsWith("DailyWorkReport.")).length,
    0,
  );
});
test("server scopes the report by active date and employee even with other submitted records", async (t) => {
  const db = await reporting(t);
  await db.open();
  stored(db, "2027-01-01", "SUBMITTED");
  const other = stored(db, day, "SUBMITTED");
  other.employeeId = id();
  const draft = stored(db);
  await db.close(404, reference(other));
  const result = await db.close(200, finalBody(draft));
  assert.equal(result.data.workReport.report.id, String(draft._id));
  assert.deepEqual(
    db.reports.map((r) => r.__v),
    [1, 1, 2],
  );
});
test("Attendance and Leave coordination rechecks the active session when an approval wins", async (t) => {
  const db = await reporting(t);
  await db.open();
  const current = stored(db);
  db.attempts = 0;
  db.retry = () => {
    db.employee.leaveCoordinationVersion++;
    db.requests.push(leave(db, "FIRST_HALF"));
  };
  const result = (await db.close(200, finalBody(current))).data;
  assert.equal(result.workReport.report.version, 2);
  assert.equal(db.attempts, 2);
  assert.equal(db.employee.leaveCoordinationVersion, 6);
  assert.equal(db.requests[0].status, "APPROVED");
});

const jsonBytes = (body) => Buffer.byteLength(JSON.stringify(body), "utf8");

for (const [language, symbol] of [
  ["Gujarati", "ક"],
  ["Hindi", "क"],
  ["emoji and Gujarati", "😀ક"],
  ["escaped JSON", "ક\t"],
]) {
  test("combined clock-out accepts over 16 KiB of " + language + " once", async (t) => {
    const db = await reporting(t);
    await db.open();
    const text = symbol.repeat(Math.floor(2000 / symbol.length));
    const body = finalBody(null, text);
    assert.ok(jsonBytes(body) > 16 * 1024 && jsonBytes(body) <= 64 * 1024);
    const before = db.attempts;
    await db.close(200, body);
    assert.equal(db.attempts, before + 1);
    assert.equal(db.reports.length, 1);
    assert.equal(db.reports[0].status, "SUBMITTED");
    for (const field of REPORT_SECTIONS) {
      assert.equal(db.reports[0][field], text.trim());
    }
    await db.close(409, body);
    assert.equal(db.reports.length, 1);
  });
}

test("clock-out distinguishes transport overflow from section length without completing the session", async (t) => {
  const db = await reporting(t);
  await db.open();
  const before = db.attempts;
  const body = finalBody(null, "क".repeat(2000));
  const key = REPORT_SECTIONS[0];
  body.workReport[key] += "x";
  assert.ok(jsonBytes(body) > 16384 && jsonBytes(body) < 65536);
  await db.close(400, body);
  // JSON whitespace exercises the transport boundary with identical valid report fields.
  const raw = JSON.stringify(finalBody());
  const exact = Buffer.from(raw + " ".repeat(65536 - Buffer.byteLength(raw)));
  const overflow = Buffer.concat([exact, Buffer.from(" ")]);
  assert.equal(exact.length, 65536);
  assert.equal(overflow.length, 65537);
  await db.close(413, overflow);
  assert.equal(db.attempts, before);
  assert.equal(db.attendance[0].clockOutAt, null);
  assert.equal(db.reports.length, 0);
  await db.close(200, exact);
  assert.equal(db.attempts, before + 1);
  assert.equal(db.reports.length, 1);
});

test("standalone create, edit and version-only submit retain their scoped parser", async (t) => {
  const db = await setup(t);
  const sections = finalBody(null, "ક".repeat(2000)).workReport;
  const content = Object.fromEntries(
    REPORT_SECTIONS.map((key) => [key, sections[key]]),
  );
  const create = { reportDate: day, ...content };
  assert.ok(jsonBytes(create) > 16384 && jsonBytes(create) < 65536);
  await db.call("POST", "", 413, { ...create, extra: "x".repeat(65536) });
  const draft = (await db.call("POST", "", 201, create)).data.report;
  const path = "/" + draft.id;
  const update = {
    ...content,
    version: draft.version,
    [REPORT_SECTIONS[0]]: "क".repeat(2000),
  };
  assert.ok(jsonBytes(update) > 16384 && jsonBytes(update) < 65536);
  await db.call("PATCH", path, 413, { ...update, extra: "x".repeat(65536) });
  const saved = (await db.call("PATCH", path, 200, update)).data.report;
  assert.equal(saved.version, 1);
  assert.equal(saved[REPORT_SECTIONS[0]], update[REPORT_SECTIONS[0]]);
  // Submit retains the same parser. Unexpected fields reach input validation.
  await db.call("POST", path + "/submit", 400, {
    version: saved.version,
    extra: "x".repeat(16385),
  });
  await db.call("POST", path + "/submit", 413, {
    version: saved.version,
    extra: "x".repeat(65536),
  });
  await db.call("POST", path + "/submit", 200, { version: saved.version });
});

test("ordinary clock-in keeps its 16 KiB parser and optional clock-out remains bodyless", async (t) => {
  const db = await reporting(t, false);
  const payload = { note: "a".repeat(16385) };
  assert.ok(jsonBytes(payload) > 16384 && jsonBytes(payload) < 65536);
  await db.call("POST", "attendance/clock-in", 413, payload);
  assert.equal(db.attempts, 0);
  await db.open();
  await db.close(200);
  assert.equal(db.reports.length, 0);
});
