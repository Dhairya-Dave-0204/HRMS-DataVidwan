import { ROLES } from "#src/constants/roles";
import { PERMISSIONS } from "#src/constants/permissions";
import { LeaveScriptError, options, run } from "#src/scripts/leaveCli";

export async function migrate(db, { dryRun }, log = console.log) {
  const roles = db.collection("roles");
  const filter = { name: ROLES.EMPLOYEE, isSystemRole: true };
  const permission = PERMISSIONS.LEAVE_CANCEL_OWN;
  const role = await roles.findOne(filter, { projection: { permissions: 1 } });
  if (!role) throw new LeaveScriptError("EMPLOYEE system role not found.");
  if (!Array.isArray(role.permissions))
    throw new LeaveScriptError("Invalid EMPLOYEE permissions.");
  log(permission, {
    dryRun,
    alreadyConfigured: role.permissions.includes(permission),
  });
  if (dryRun) return;
  const target = { ...filter, _id: role._id };
  const { matchedCount, modifiedCount } = await roles.updateOne(target, {
    $addToSet: { permissions: permission },
  });
  log("Permission update", { matchedCount, modifiedCount });
  if (
    matchedCount !== 1 ||
    !(await roles.findOne({ ...target, permissions: permission }))
  ) {
    throw new LeaveScriptError("EMPLOYEE permission verification failed.");
  }
  log("Employee cancellation permission verified.");
}

if (import.meta.main) await run(options, migrate);
