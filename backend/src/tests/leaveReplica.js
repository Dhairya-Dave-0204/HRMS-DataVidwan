import { execFileSync } from "node:child_process";
// Explicit CLI only. Never import app/server, environment settings or normal DB setup.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  mkdir,
  readdir,
  readlink,
  readFile,
  realpath,
  writeFile,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { User } from "#src/modules/users/models/user.model";
import { Employee } from "#src/modules/employees/models/employee.model";
import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { Attendance } from "#src/modules/attendance/models/attendance.model";
import { ATTENDANCE_CONFIG } from "#src/config/attendance";
import { organizationTime } from "#src/modules/attendance/utils/attendance.utils";
import { parseApplication } from "#src/modules/leaves/validators/leave.validator";
import { submitLeave } from "#src/modules/leaves/services/leave.service";
import {
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
} from "#src/modules/leaves/services/leaveLifecycle.service";
import { coverageForDay } from "#src/modules/leaves/services/leaveCoverage.service";
import {
  clockIn,
  clockOut,
} from "#src/modules/attendance/services/attendance.service";

const address = "127.0.0.1:49197";
const objectId = () => new mongoose.Types.ObjectId();

export function destination(run) {
  if (typeof run !== "string" || !/^[a-f0-9]{24}$/.test(run))
    throw new Error("Invalid run ID");
  const db = "hrms10h_" + run;
  const set = "rs10h_" + run;
  const folder = join(tmpdir(), db);
  return {
    db,
    set,
    folder,
    uri:
      "mongodb://" +
      address +
      "/" +
      db +
      "?replicaSet=" +
      set +
      "&directConnection=true",
  };
}

export function checkInput(env) {
  const target = destination(env.HRMS_10H_RUN);
  if (
    env.NODE_ENV !== "test" ||
    env.HRMS_10H_OPT_IN !== "DISPOSABLE_ONLY" ||
    "MONGO_URI" in env ||
    "MONGODB_URI" in env ||
    env.HRMS_10H_URI !== target.uri
  ) {
    throw new Error("Refusing unverified target");
  }
  return target;
}

export function verifyMarker(target, folder, marker) {
  assert.deepEqual(target, destination(target.db.slice("hrms10h_".length)));
  assert.equal(folder, target.folder);
  assert.deepEqual(JSON.parse(marker), { uri: target.uri, set: target.set });
}

export function verifyOwner(target, expected, actual) {
  assert.ok(Number.isSafeInteger(expected.pid) && expected.pid > 0);
  assert.equal(actual.pid, expected.pid);
  assert.equal(actual.started, expected.started);
  assert.match(expected.started, /^\d{17,19}$/);
  assert.equal(actual.exe, expected.exe);
  assert.match(actual.exe, /^[A-Za-z]:\\.*\\mongod\.exe$/i);
  assert.deepEqual(actual.listeners, ["127.0.0.1"]);
  const args =
    '--dbpath "' +
    target.folder +
    '" --logpath "' +
    join(target.folder, "mongod.log") +
    '" --bind_ip 127.0.0.1 --port 49197 --replSet ' +
    target.set;
  assert.ok(
    [actual.exe, '"' + actual.exe + '"'].some(
      (exe) => actual.command === exe + " " + args,
    ),
  );
}

export function linuxStart(stat) {
  // Field 22 follows the parenthesized comm, which can contain spaces and parentheses.
  const ticks = stat.slice(stat.lastIndexOf(")") + 2).split(/\s+/)[19];
  assert.match(ticks, /^[1-9]\d*$/);
  return ticks;
}

export function linuxListener(tables, sockets) {
  const rows = tables
    .flatMap((table) => table.trim().split("\n").slice(1))
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (row) =>
        row[3] === "0A" &&
        row[1].endsWith(":" + (49197).toString(16).toUpperCase()),
    );
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row[1].split(":")[0], "0100007F");
  assert.match(row[9], /^[1-9]\d*$/);
  assert.ok(sockets.includes("socket:[" + row[9] + "]"));
}

export function verifyLinuxOwner(target, owner, actual, home) {
  assert.ok(Number.isSafeInteger(owner.pid) && owner.pid > 1);
  assert.match(owner.started, /^[1-9]\d*$/);
  assert.match(owner.boot, /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
  assert.equal(owner.exe, home + "/hrms-tools/mongodb/bin/mongod");
  assert.deepEqual(actual.identity, owner);
  assert.deepEqual(actual.argv, [
    owner.exe,
    "--dbpath",
    target.folder,
    "--logpath",
    target.folder + "/mongod.log",
    "--bind_ip",
    "127.0.0.1",
    "--port",
    "49197",
    "--replSet",
    target.set,
  ]);
  linuxListener(actual.tables, actual.sockets);
}

async function linuxOwner(target, owner) {
  assert.ok(Number.isSafeInteger(owner.pid) && owner.pid > 1);
  const root = "/proc/" + owner.pid;
  const ticks = async () => linuxStart(await readFile(root + "/stat", "utf8"));
  const started = await ticks();
  const identity = {
    pid: Number((await readFile(root + "/stat", "utf8")).split(" ")[0]),
    started,
    exe: await readlink(root + "/exe"),
    boot: (await readFile("/proc/sys/kernel/random/boot_id", "utf8")).trim(),
  };
  const argv = (await readFile(root + "/cmdline", "utf8")).split("\0");
  assert.equal(argv.pop(), "");
  const tables = await Promise.all(
    ["tcp", "tcp6"].map((name) => readFile("/proc/net/" + name, "utf8")),
  );
  const sockets = await Promise.all(
    (await readdir(root + "/fd")).map((fd) =>
      readlink(root + "/fd/" + fd).catch((error) => {
        if (error.code !== "ENOENT") throw error;
        return null;
      }),
    ),
  );
  verifyLinuxOwner(
    target,
    owner,
    { identity, argv, tables, sockets },
    homedir(),
  );
  assert.equal(await ticks(), started);
}

export function checkPlatform(platform) {
  assert.ok(["win32", "linux"].includes(platform));
}

export async function checkOwner(target) {
  checkPlatform(process.platform);
  const file = (name) => readFile(join(target.folder, name), "utf8");
  verifyMarker(
    target,
    await realpath(target.folder),
    await file("hrms-plan.json"),
  );
  const owner = JSON.parse(await file("hrms-owner.json"));
  if (process.platform === "linux") return linuxOwner(target, owner);
  const script = String.raw`
    $ErrorActionPreference = 'Stop'
    $ports = @(Get-NetTCPConnection -State Listen -LocalPort 49197)
    if ($ports.Count -ne 1) { throw 'Ambiguous listener' }
    $id = $ports[0].OwningProcess
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id"
    $started = (Get-Process -Id $id).StartTime.ToUniversalTime().Ticks.ToString()
    @{ pid=$id; started=$started; exe=$p.ExecutablePath; command=$p.CommandLine
       listeners=@($ports[0].LocalAddress) } | ConvertTo-Json -Compress
  `;
  const shell = join(
    process.env.SystemRoot,
    "System32/WindowsPowerShell/v1.0/powershell.exe",
  );
  const info = execFileSync(
    shell,
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, timeout: 15000, stdio: ["ignore", "pipe", "pipe"] },
  );
  verifyOwner(target, owner, JSON.parse(info));
}

export function verifyReplica(target, hello, options, databases) {
  assert.equal(hello.setName, target.set);
  assert.equal(hello.isWritablePrimary, true);
  assert.ok(
    hello.logicalSessionTimeoutMinutes > 0 && hello.maxWireVersion >= 7,
  );
  assert.deepEqual(hello.hosts, ["localhost:49197"]);
  assert.equal(hello.me, "localhost:49197");
  assert.equal(options.net.bindIp, "127.0.0.1");
  assert.equal(options.net.port, 49197);
  assert.equal(resolve(options.storage.dbPath), target.folder);
  assert.ok(
    databases.every(({ name }) => ["admin", "local", "config"].includes(name)),
  );
}

// Release contenders together. A 409 is an allowed loss only where the case permits it.
async function race(operations) {
  let release;
  const barrier = new Promise((resolve) => {
    release = resolve;
  });
  const tasks = operations.map((operation) => barrier.then(operation));
  release();
  const results = await Promise.allSettled(tasks);
  for (const r of results)
    if (r.status === "rejected") assert.equal(r.reason.statusCode, 409);
  return results.map((r) => (r.status === "fulfilled" ? r.value : null));
}

const full = "FULL_DAY",
  first = "FIRST_HALF",
  second = "SECOND_HALF";
const pairs = [
  ["apply", "apply"],
  ["first", "first"],
  ["first", "second"],
  ["first", "second"],
  ["apply", "apply", "apply"],
  ["cancel", "cancel"],
  ["approve", "cancel"],
  ["reject", "cancel"],
  ["approve", "reject"],
  ["approve", "approve"],
  ["reject", "reject"],
  ["approve", "in"],
  ["approve", "in"],
  ["approve", "in"],
  ["approve", "out"],
  ["in", "in", "cancel"],
  ["read", "approve", "read"],
];

async function scenario(number, names, day, reviewerUserId) {
  const date = new Date(day);
  const userId = objectId();
  const employee = await Employee.create({
    userId,
    firstName: "Test",
    lastName: "Employee",
    employeeCode: String(userId),
    attendanceStartDate: date,
    leaveStartDate: date,
  });
  const employeeId = employee._id;
  const allocatedUnits = number === 4 ? 1 : 20;
  const identity = {
    employeeId,
    year: date.getUTCFullYear(),
    leaveType: "CASUAL",
  };
  await LeaveBalance.create({ ...identity, allocatedUnits });
  const apply = (durationType) =>
    submitLeave(
      userId,
      parseApplication({
        startDate: day,
        endDate: day,
        durationType,
        leaveType: "CASUAL",
        reason: "Isolated test",
      }),
    );
  const review = (requestId) => ({
    reviewerUserId,
    requestId,
    reviewRemarks: "Isolated review",
  });
  let requestId;
  if (number === 14)
    await approveLeaveRequest(review((await apply(first)).request.id));
  if (number >= 6) {
    const slot =
      number === 14 ? second : [13, 15].includes(number) ? first : full;
    requestId = (await apply(slot)).request.id;
  }
  if (number === 15) await clockIn(userId);
  const actions = {
    apply: () => apply(full),
    first: () => apply(first),
    second: () => apply(second),
    cancel: () => cancelLeaveRequest(userId, requestId),
    approve: () => approveLeaveRequest(review(requestId)),
    reject: () => rejectLeaveRequest(review(requestId)),
    in: () => clockIn(userId),
    out: () => clockOut(userId),
    read: async () => ({ coverage: await coverageForDay(employeeId, date) }),
  };
  const prior = await Employee.findById(employeeId)
    .select("_id leaveCoordinationVersion")
    .lean();
  const results = await race(names.map((name) => actions[name]));
  const wins = results.filter((r, i) => r && names[i] !== "read").length;
  const expected = [3, 16].includes(number)
    ? [2]
    : [13, 15].includes(number)
      ? [1, 2]
      : [1];
  assert.ok(expected.includes(wins));
  const owner = await Employee.findById(employeeId)
    .select("_id leaveCoordinationVersion")
    .lean();
  assert.equal(
    owner.leaveCoordinationVersion,
    prior.leaveCoordinationVersion + wins,
  );
  const rows = await LeaveRequest.find({ employeeId }).lean();
  const attendance = await Attendance.find({ employeeId }).lean();
  const balance = await LeaveBalance.findOne(identity).lean();
  const units = (status) =>
    rows
      .filter((r) => r.status === status)
      .reduce((n, r) => n + r.totalUnits, 0);
  assert.equal(rows.length, number <= 5 ? wins : number === 14 ? 2 : 1);
  assert.equal(balance.allocatedUnits, allocatedUnits);
  assert.equal(balance.reservedUnits, units("PENDING"));
  assert.equal(balance.consumedUnits, units("APPROVED"));
  assert.ok(balance.reservedUnits + balance.consumedUnits <= allocatedUnits);
  const active = rows.filter((r) => ["APPROVED", "PENDING"].includes(r.status));
  assert.ok(
    active.length <= 1 ||
      active
        .map((r) => r.durationType)
        .sort()
        .join() === [first, second].join(),
  );
  assert.ok(units("APPROVED") < 2 || attendance.length === 0);
  if (number <= 5) assert.ok(rows.every((r) => r.status === "PENDING"));
  const target = rows.find((r) => r._id.equals(requestId));
  const terminal = {
    cancel: "CANCELLED",
    approve: "APPROVED",
    reject: "REJECTED",
  };
  if (requestId) {
    const winner = names.find((name, i) => terminal[name] && results[i]);
    assert.equal(target.status, terminal[winner] ?? "PENDING");
  }
  for (const [i, name] of names.entries()) {
    if (name === "read") {
      assert.ok(results[i]);
      assert.ok(
        results[i].coverage === null || results[i].coverage.approvedDays === 1,
      );
    }
    if (results[i]?.request)
      assert.ok(
        rows.some(
          (row) =>
            row._id.equals(results[i].request.id) &&
            row.status === results[i].request.status,
        ),
      );
  }
  if ([13, 15].includes(number)) assert.ok(results[1]);
  if (number === 16) assert.ok(results[2]);
  const opened = names.some((name, i) => name === "in" && results[i]);
  assert.equal(attendance.length, Number(opened || number === 15));
  if (number === 15) assert.ok(attendance[0].clockOutAt);
  if (number === 16) {
    const completed = await race([actions.out, actions.out]);
    assert.equal(completed.filter(Boolean).length, 1);
    const final = await Attendance.find({ employeeId }).lean();
    assert.equal(final.length, 1);
    assert.ok(final[0].clockOutAt);
    const after = await Employee.findById(employeeId)
      .select("_id leaveCoordinationVersion")
      .lean();
    assert.equal(
      after.leaveCoordinationVersion,
      owner.leaveCoordinationVersion + 1,
    );
  }
}

let phase = "configuration";
async function main() {
  checkPlatform(process.platform);
  const mode = process.argv[2];
  if (!mode || mode === "--plan") {
    pairs.forEach((names, i) => console.log(i + 1, names.join(" / ")));
    return;
  }
  if (mode === "--prepare") {
    const run = randomBytes(12).toString("hex");
    const { folder, set, uri } = destination(run);
    await mkdir(folder, { mode: 0o700 });
    await writeFile(
      join(folder, "hrms-plan.json"),
      JSON.stringify({ uri, set }),
      { flag: "wx" },
    );
    console.log(JSON.stringify({ run, folder, set, uri }));
    return;
  }
  assert.ok(["--owner", "--ready", "--run"].includes(mode));
  const target = checkInput(process.env);
  phase = "local ownership";
  await checkOwner(target);
  if (mode === "--owner") return console.log("Verified local mongod owner");
  const local = organizationTime(new Date(), ATTENDANCE_CONFIG.timezone);
  if (mode === "--run") {
    assert.ok(
      ATTENDANCE_CONFIG.workingDays.includes(new Date(local.date).getUTCDay()),
    );
    assert.ok(local.milliseconds < 23 * 3600000);
  }
  phase = "replica identity";
  const client = new mongoose.mongo.MongoClient(target.uri, {
    serverSelectionTimeoutMS: 5000,
  });
  try {
    await client.connect();
    const admin = client.db("admin");
    const hello = await admin.command({ hello: 1 });
    const options = await admin.command({ getCmdLineOpts: 1 });
    const { databases } = await admin.command({
      listDatabases: 1,
      nameOnly: true,
    });
    verifyReplica(target, hello, options.parsed, databases);
    assert.equal(client.db().databaseName, target.db);
    await checkOwner(target);
    if (mode === "--ready")
      return console.log(
        "Verified isolated writable primary",
        target.set,
        target.db,
      );
    // Single-use local ownership marker. Reusing a previously opened run is forbidden.
    await writeFile(join(target.folder, "hrms-run.lock"), target.db, {
      flag: "wx",
    });
    mongoose.set("autoIndex", false);
    mongoose.set("autoCreate", false);
    mongoose.connection.setClient(client);
    phase = "isolated fixture setup";
    for (const model of [
      Employee,
      User,
      LeaveBalance,
      LeaveRequest,
      Attendance,
    ]) {
      await model.createCollection();
      await model.createIndexes();
    }
    const reviewer = await User.create({
      email: "reviewer@example.invalid",
      passwordHash: "$2b$12$" + "x".repeat(53),
      roles: [objectId()],
    });
    for (const [i, names] of pairs.entries()) {
      phase = "race " + (i + 1);
      await scenario(i + 1, names, local.date, reviewer._id);
      console.log("PASS", phase);
    }
  } finally {
    await client.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch(() => {
    console.error(
      "Stage 10H stopped at " +
        phase +
        ". Check isolation and persisted invariants.",
    );
    process.exitCode = 1;
  });
}
