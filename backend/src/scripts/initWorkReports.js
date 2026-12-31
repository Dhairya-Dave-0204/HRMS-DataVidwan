import { inspectStorage } from "#src/modules/workReports/storage";
import { parseMode } from "#src/scripts/provisionWorkReportPermissions";
import { run, LeaveScriptError } from "#src/scripts/leaveCli";

export async function initialize(db, { dryRun }, log = console.log) {
  const plan = await inspectStorage(db);
  log(plan);
  if (dryRun || plan.ready) return plan;
  if (plan.conflicts.length)
    throw new LeaveScriptError("Conflicting work report storage.");
  try {
    if (!plan.exists) await db.createCollection(plan.collection);
    for (const { key, unique } of plan.missing)
      await db
        .collection(plan.collection)
        .createIndex(key, unique ? { unique: true } : {});
  } catch (error) {
    log(
      error.code === 11000
        ? "Duplicate employee/date identities prevented index creation."
        : "Storage initialization stopped.",
    );
    log(await inspectStorage(db));
    throw new LeaveScriptError(
      error.code === 11000
        ? "Duplicate employee/date identities."
        : "Initialization incomplete.",
    );
  }
  const result = await inspectStorage(db);
  log(result);
  if (!result.ready)
    throw new LeaveScriptError("Work report storage verification failed.");
  return result;
}
if (import.meta.main) await run(parseMode, initialize);
