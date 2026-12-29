import { ROLES } from "#src/constants/roles";
import { PERMISSIONS } from "#src/constants/permissions";
import { Role } from "#src/modules/roles/models/role.model";

class MigrationError extends Error {}

export async function migrateHolidayPermission() {
  const filter = { name: ROLES.EMPLOYEE, isSystemRole: true };
  const permission = PERMISSIONS.HOLIDAY_READ_ALL;
  const role = await Role.findOne(filter).select("_id").lean();
  if (!role) throw new MigrationError("EMPLOYEE system role not found.");

  const target = { ...filter, _id: role._id };
  const result = await Role.updateOne(
    target,
    { $addToSet: { permissions: permission } },
    { runValidators: true, timestamps: false },
  );
  if (
    result.matchedCount !== 1 ||
    !(await Role.exists({ ...target, permissions: permission }))
  ) {
    throw new MigrationError(
      "EMPLOYEE holiday permission verification failed.",
    );
  }
  return result.modifiedCount === 1;
}

if (import.meta.main) {
  const { env } = await import("#src/config/environment");
  const { connectDB, disconnectDB } = await import("#src/config/database");
  try {
    if (env.NODE_ENV !== "development") {
      throw new MigrationError(
        "Holiday permission migration requires development mode.",
      );
    }
    await connectDB();
    const added = await migrateHolidayPermission();
    console.log(
      "[Migration] EMPLOYEE holiday:read:all verified.",
      added ? "Added." : "Already present.",
    );
  } catch (error) {
    console.error(
      "[Migration]",
      error instanceof MigrationError
        ? error.message
        : "Database operation failed.",
    );
    process.exitCode = 1;
  } finally {
    try {
      await disconnectDB();
    } catch {
      console.error("[Migration] Database disconnection failed.");
      process.exitCode = 1;
    }
  }
}
