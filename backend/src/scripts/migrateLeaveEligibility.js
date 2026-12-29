import {
  parseCalendarDate,
  isCanonicalDate,
} from "#src/modules/attendance/utils/attendance.utils";
import { LeaveScriptError, options, run } from "#src/scripts/leaveCli";

export function parseArgs(args) {
  const { date, dryRun } = options(args, ["date"]);
  try {
    return { date: parseCalendarDate(date), dryRun };
  } catch {
    throw new LeaveScriptError(
      "Provide one valid --date=YYYY-MM-DD and optionally --dry-run.",
    );
  }
}

const pending = {
  $expr: { $in: [{ $type: "$leaveStartDate" }, ["missing", "null"]] },
};

async function counts(employees) {
  const totals = { pending: 0, configured: 0, invalid: 0 };
  for await (const { leaveStartDate: date } of employees.find(
    {},
    { projection: { leaveStartDate: 1 } },
  )) {
    if (date == null) totals.pending++;
    else if (date instanceof Date && isCanonicalDate(date)) totals.configured++;
    else totals.invalid++;
  }
  return totals;
}

export async function migrate(db, { date, dryRun }, log = console.log) {
  const employees = db.collection("employees");
  const before = await counts(employees);
  log("Leave eligibility", {
    date: date.toISOString().slice(0, 10),
    dryRun,
    ...before,
  });
  if (dryRun) return before;
  const { matchedCount, modifiedCount } = await employees.updateMany(pending, {
    $set: { leaveStartDate: date },
  });
  const after = await counts(employees);
  log("Eligibility verification", { matchedCount, modifiedCount, ...after });
  if (
    matchedCount !== modifiedCount ||
    after.pending ||
    after.configured < before.configured + modifiedCount
  ) {
    throw new LeaveScriptError(
      "Eligibility verification failed. Review employee counts.",
    );
  }
  return after;
}

if (import.meta.main) await run(parseArgs, migrate);
