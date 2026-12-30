import { ROLES } from "#src/constants/roles";
import { PERMISSIONS } from "#src/constants/permissions";
import { run, LeaveScriptError } from "#src/scripts/leaveCli";

export function parseMode(args) {
  if (args.length !== 1 || !["--dry-run", "--apply"].includes(args[0])) {
    throw new LeaveScriptError("Choose --dry-run or --apply.");
  }
  return { dryRun: args[0] === "--dry-run" };
}

export async function provision(db, { dryRun }, log = console.log) {
  const roles = db.collection("roles");
  const filter = { name: ROLES.EMPLOYEE, isSystemRole: true };
  const role = await roles.findOne(filter, { projection: { permissions: 1 } });
  if (!Array.isArray(role?.permissions))
    throw new LeaveScriptError("Invalid employee role.");
  const required = Object.entries(PERMISSIONS)
    .filter(([key]) => key.startsWith("WORK_REPORT_"))
    .map(([, value]) => value);
  const missing = required.filter((value) => !role.permissions.includes(value));
  log("Missing employee work report permissions", missing);
  if (dryRun || !missing.length) return;
  const result = await roles.updateOne(
    { ...filter, _id: role._id },
    { $addToSet: { permissions: { $each: required } } },
  );
  if (result.matchedCount !== 1)
    throw new LeaveScriptError("Employee role changed.");
  log("Employee permissions updated", result.modifiedCount);
}
if (import.meta.main) await run(parseMode, provision);
