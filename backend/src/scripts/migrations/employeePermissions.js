import { env } from "#src/config/environment";

import { connectDB, disconnectDB } from "#src/config/database";

import { ROLES } from "#src/constants/roles";
import { PERMISSIONS } from "#src/constants/permissions";

import { Role } from "#src/modules/roles/models/role.model";

const migrateEmployeePermissions = async () => {
  try {
    console.log("[Migration] Starting Employee permission migration.");

    if (env.NODE_ENV !== "development") {
      throw new Error("This migration is currently restricted to development.");
    }

    await connectDB();

    const employeeRole = await Role.findOne({
      name: ROLES.EMPLOYEE,
      isSystemRole: true,
    })
      .select("_id name permissions")
      .lean();

    if (!employeeRole) {
      throw new Error(
        "Employee system role was not found. Verify database seeding.",
      );
    }

    const permission = PERMISSIONS.DIRECTORY_READ_ALL;

    const result = await Role.updateOne(
      {
        _id: employeeRole._id,
        name: ROLES.EMPLOYEE,
        isSystemRole: true,
      },
      {
        $addToSet: {
          permissions: permission,
        },
      },
      {
        runValidators: true,
        timestamps: false,
      },
    );

    if (result.matchedCount !== 1) {
      throw new Error("Employee role could not be updated.");
    }

    const updatedRole = await Role.findById(employeeRole._id)
      .select("name permissions")
      .lean();

    if (!updatedRole || !updatedRole.permissions.includes(permission)) {
      throw new Error("Permission migration verification failed.");
    }

    if (result.modifiedCount === 1) {
      console.log("[Migration] Employee directory permission added.");
    } else {
      console.log("[Migration] Employee directory permission already exists.");
    }

    console.log(
      "[Migration] Total Employee permissions:",
      updatedRole.permissions.length,
    );

    console.log("[Migration] Permission migration completed.");
  } catch (error) {
    console.error("[Migration] Failed:", error.message);

    process.exitCode = 1;
  } finally {
    try {
      await disconnectDB();
    } catch (error) {
      console.error(
        "[Migration] Database disconnection failed:",
        error.message,
      );

      process.exitCode = 1;
    }
  }
};

await migrateEmployeePermissions();
