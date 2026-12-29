import mongoose from "mongoose";
import { LEAVE_CONFIG } from "#src/config/leave";
import { PAID_LEAVE_TYPES } from "#src/constants/leaveTypes";
import { isCanonicalDate } from "#src/modules/attendance/utils/attendance.utils";
import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";
import { validBalance } from "#src/modules/leaves/utils/leave.utils";
import { ensureIndexes } from "#src/scripts/initLeave";
import { LeaveScriptError, options, run } from "#src/scripts/leaveCli";

export function parseArgs(args) {
  const {
    year,
    dryRun,
    "employee-id": id,
  } = options(args, ["year", "employee-id"]);
  if (!/^[1-9]\d{3}$/.test(year))
    throw new LeaveScriptError("Expected --year=1000 through 9999.");
  if (id && !/^[a-f\d]{24}$/i.test(id))
    throw new LeaveScriptError("Invalid Employee ObjectId.");
  return {
    year: Number(year),
    dryRun,
    employeeId: id ? new mongoose.Types.ObjectId(id) : undefined,
  };
}

const allocations = Object.fromEntries(
  PAID_LEAVE_TYPES.map((type) => [
    type,
    LEAVE_CONFIG.leaveTypes[type].annualUnits,
  ]),
);

function skipReason(employee, year) {
  const date = employee.leaveStartDate;
  if (date == null) return "unconfigured";
  if (!(date instanceof Date) || !isCanonicalDate(date))
    return "invalidEligibility";
  if (date.getUTCFullYear() > year) return "futureEligibility";
}

async function inspect(collection, identity, session) {
  // A plain find on a missing collection yields an empty cursor without creating it.
  const rows = await collection.find(identity, { session }).toArray();
  const missing = new Set(PAID_LEAVE_TYPES);
  const discrepancies = [];
  let integrityIssues = 0;
  for (const row of rows) {
    if (
      !(row.employeeId instanceof mongoose.Types.ObjectId) ||
      !row.employeeId.equals(identity.employeeId) ||
      row.year !== identity.year ||
      !missing.delete(row.leaveType) ||
      !validBalance(row) ||
      !(row.createdAt instanceof Date) ||
      !(row.updatedAt instanceof Date) ||
      !Number.isFinite(+row.createdAt) ||
      !Number.isFinite(+row.updatedAt)
    ) {
      integrityIssues++;
      continue;
    }
    if (row.allocatedUnits !== allocations[row.leaveType])
      discrepancies.push(row.leaveType);
  }
  return {
    missing: [...missing],
    preserved: rows.length,
    discrepancies,
    integrityIssues,
  };
}

async function provisionOne(db, employeeId, year, session) {
  const employee = await db.collection("employees").findOne(
    { _id: employeeId },
    {
      projection: { leaveStartDate: 1 },
      session,
    },
  );
  if (!employee) throw new LeaveScriptError("Employee no longer exists.");
  const skipped = skipReason(employee, year);
  if (skipped) return { skipped };

  const balances = db.collection("leavebalances");
  const identity = { employeeId, year };
  const plan = await inspect(balances, identity, session);
  if (!session || plan.integrityIssues || !plan.missing.length) return plan;

  const now = new Date();
  const inserts = [];
  for (const leaveType of plan.missing) {
    const balance = new LeaveBalance({
      ...identity,
      leaveType,
      allocatedUnits: allocations[leaveType],
      reservedUnits: 0,
      consumedUnits: 0,
      createdAt: now,
      updatedAt: now,
    });
    await balance.validate();
    inserts.push(balance.toObject());
  }
  await balances.insertMany(inserts, { session, ordered: true });
  const verified = await inspect(balances, identity, session);
  if (
    verified.missing.length ||
    verified.integrityIssues ||
    verified.discrepancies.some((type) => plan.missing.includes(type))
  ) {
    throw new LeaveScriptError(
      "Balance verification failed inside the transaction.",
    );
  }
  return { ...plan, created: inserts.length };
}

function duplicateIdentity(error) {
  const detail = error.writeErrors?.[0]?.err ?? error;
  const key =
    detail.keyPattern ?? detail.errInfo?.keyPattern ?? error.keyPattern;
  return (
    error.code === 11000 &&
    key?.employeeId === 1 &&
    key.year === 1 &&
    key.leaveType === 1 &&
    Object.keys(key).length === 3
  );
}

async function transact(client, work) {
  const session = client.startSession();
  try {
    return await session.withTransaction(() => work(session), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    });
  } finally {
    await session.endSession();
  }
}

async function prepare(db) {
  const hello = await db.command({ hello: 1 });
  const sharded = hello.msg === "isdbgrid";
  if (
    (!hello.setName && !sharded) ||
    hello.logicalSessionTimeoutMinutes == null ||
    !(hello.maxWireVersion >= (sharded ? 8 : 7))
  ) {
    throw new LeaveScriptError(
      "Provisioning requires a transaction-capable replica set or sharded deployment.",
    );
  }
  // Confirm actual session support before any collection or index creation.
  await transact(db.client, (session) =>
    db.collection("employees").findOne({}, { projection: { _id: 1 }, session }),
  );
  await ensureIndexes(db, LeaveBalance);
}

export async function provision(
  db,
  { year, employeeId, dryRun },
  log = console.log,
) {
  const employees = db.collection("employees");
  const filter = employeeId ? { _id: employeeId } : {};
  if (
    employeeId &&
    !(await employees.findOne(filter, { projection: { _id: 1 } }))
  ) {
    throw new LeaveScriptError("Target Employee not found.");
  }
  const summary = {
    year,
    dryRun,
    scope: employeeId ? "single employee" : "all employees",
    examined: 0,
    eligible: 0,
    skipped: 0,
    unconfigured: 0,
    futureEligibility: 0,
    invalidEligibility: 0,
    missing: 0,
    created: 0,
    preserved: 0,
    discrepancies: 0,
    integrityIssues: 0,
    failed: 0,
    verified: 0,
  };
  log("Expected allocations in units", allocations);
  if (!dryRun) await prepare(db);

  // Count only committed results. The driver may repeat the entire callback.
  for await (const { _id } of employees.find(filter, {
    projection: { _id: 1 },
  })) {
    summary.examined++;
    const work = (session) => provisionOne(db, _id, year, session);
    let plan;
    try {
      if (dryRun) plan = await work();
      else {
        try {
          plan = await transact(db.client, work);
        } catch (error) {
          if (!duplicateIdentity(error)) throw error;
          // A competing insert can abort the transaction. Re-read in a new one.
          plan = await transact(db.client, work);
        }
      }
    } catch (error) {
      summary.failed++;
      log("Provisioning stopped at employee number", summary.examined, summary);
      throw error;
    }
    if (plan.skipped) {
      summary.skipped++;
      summary[plan.skipped]++;
      continue;
    }
    summary.eligible++;
    summary.missing += plan.missing.length;
    summary.created += plan.created ?? 0;
    summary.preserved += plan.preserved;
    summary.discrepancies += plan.discrepancies.length;
    summary.integrityIssues += plan.integrityIssues;
    if (plan.integrityIssues) summary.failed++;
    else if (!dryRun) summary.verified++;
    if (
      plan.integrityIssues ||
      plan.discrepancies.length ||
      (dryRun && plan.missing.length)
    ) {
      log("Employee number", summary.examined, plan);
    }
  }
  log(dryRun ? "Provisioning preview" : "Provisioning verification", summary);
  if (!dryRun && (summary.failed || summary.verified !== summary.eligible)) {
    throw new LeaveScriptError(
      "Some balances could not be verified. Review integrity issues.",
    );
  }
  return summary;
}

if (import.meta.main) await run(parseArgs, provision);
