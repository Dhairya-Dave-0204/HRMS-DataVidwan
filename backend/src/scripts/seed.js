import mongoose from "mongoose";

import { env } from "#src/config/environment";

import { connectDB, disconnectDB } from "#src/config/database";

import { ROLES, SYSTEM_ROLE_DEFINITIONS } from "#src/constants/roles";

import { ACCOUNT_STATUS } from "#src/constants/accountStatus";

import { Role } from "#src/modules/roles/models/role.model";
import { User } from "#src/modules/users/models/user.model";
import { Employee } from "#src/modules/employees/models/employee.model";
import { Session } from "#src/modules/auth/models/session.model";

import { hashPassword } from "#src/utils/password";
import { validateRoleAssignment } from "#src/utils/roleAssignment";

/*
 * Validate seed configuration.
 */

const validateSeedConfig = () => {
  if (env.NODE_ENV !== "development") {
    throw new Error("Development seeding is only allowed in development.");
  }

  const requiredVariables = [
    "EMPLOYEE_EMAIL",
    "EMPLOYEE_PASSWORD",
    "EMPLOYEE_CODE",
    "EMPLOYEE_FIRST_NAME",
    "EMPLOYEE_LAST_NAME",
  ];

  for (const variable of requiredVariables) {
    const value = env.SEED?.[variable];

    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Missing seed variable: SEED_${variable}`);
    }
  }

  const password = env.SEED.EMPLOYEE_PASSWORD;

  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "Seed password must contain at least 8 characters " +
        "and must not exceed 72 bytes.",
    );  
  }
};

/*
 * Initialize database collections and indexes.
 */

const initializeModels = async () => {
  const models = [Role, User, Employee, Session];

  for (const Model of models) {
    await Model.createCollection();
    await Model.createIndexes();
  }

  console.log("[Seed] Collections and indexes initialized.");
};

/*
 * Create default Employee role.
 * Preserve existing role configuration.
 */

const seedEmployeeRole = async () => {
  const definition = SYSTEM_ROLE_DEFINITIONS[ROLES.EMPLOYEE];

  const existingRole = await Role.findOne({
    name: definition.name,
  });

  if (existingRole) {
    if (!existingRole.isSystemRole) {
      throw new Error("Existing EMPLOYEE role is not marked as a system role.");
    }

    console.log("[Seed] Employee role already exists.");

    return existingRole;
  }

  const role = await Role.create(definition);

  console.log("[Seed] Employee role created.");

  return role;
};

/*
 * Create the development User and Employee.
 */

const seedEmployee = async (employeeRole) => {
  const email = env.SEED.EMPLOYEE_EMAIL.trim().toLowerCase();

  const employeeCode = env.SEED.EMPLOYEE_CODE.trim().toUpperCase();

  const firstName = env.SEED.EMPLOYEE_FIRST_NAME.trim();
  const lastName = env.SEED.EMPLOYEE_LAST_NAME.trim();

  // Hash outside the transaction to reduce transaction duration.
  const passwordHash = await hashPassword(env.SEED.EMPLOYEE_PASSWORD);

  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(async () => {
      const existingUser = await User.findOne({
        email,
      }).session(session);

      const existingEmployee = await Employee.findOne({
        employeeCode,
      }).session(session);

      /*
       * Handle an existing development account.
       */

      if (existingUser) {
        const linkedEmployee = await Employee.findOne({
          userId: existingUser._id,
        }).session(session);

        if (!linkedEmployee) {
          throw new Error(
            "User exists without an Employee profile. " +
              "Manual verification is required.",
          );
        }

        if (linkedEmployee.employeeCode !== employeeCode) {
          throw new Error(
            "Existing User is linked to a different employee code.",
          );
        }

        if (
          !existingEmployee ||
          !existingEmployee.userId.equals(existingUser._id)
        ) {
          throw new Error(
            "Employee code and User relationship are inconsistent.",
          );
        }

        const assignedRoles = await validateRoleAssignment(existingUser.roles, {
          session,
        });

        const hasEmployeeRole = assignedRoles.some(
          (role) => role.name === ROLES.EMPLOYEE,
        );

        if (!hasEmployeeRole) {
          throw new Error("Existing User does not have the Employee role.");
        }

        if (existingUser.status !== ACCOUNT_STATUS.ACTIVE) {
          throw new Error(
            "Existing User is not active. Account status was not changed.",
          );
        }

        return {
          created: false,
          userId: existingUser._id,
          employeeId: linkedEmployee._id,
        };
      }

      /*
       * Prevent employee code conflicts.
       */

      if (existingEmployee) {
        throw new Error("Employee code is already assigned to another User.");
      }

      /*
       * Validate assigned roles.
       */

      await validateRoleAssignment([employeeRole._id], { session });

      /*
       * Create User.
       */

      const user = new User({
        email,
        passwordHash,
        roles: [employeeRole._id],
        status: ACCOUNT_STATUS.ACTIVE,
        passwordChangedAt: new Date(),
      });

      await user.save({ session });

      /*
       * Create Employee profile.
       */

      const employee = new Employee({
        userId: user._id,
        employeeCode,
        firstName,
        lastName,
      });

      await employee.save({ session });

      return {
        created: true,
        userId: user._id,
        employeeId: employee._id,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

/*
 * Main seed execution.
 */

const runSeed = async () => {
  try {
    console.log("[Seed] Starting development database seed.");

    validateSeedConfig();

    await connectDB();

    await initializeModels();

    const employeeRole = await seedEmployeeRole();

    const result = await seedEmployee(employeeRole);

    if (result.created) {
      console.log("[Seed] Development User created.");
      console.log("[Seed] Employee profile created.");
    } else {
      console.log("[Seed] Development account already exists.");
      console.log("[Seed] Existing credentials were preserved.");
    }

    console.log("[Seed] User ID:", result.userId.toString());
    console.log("[Seed] Employee ID:", result.employeeId.toString());

    console.log("[Seed] Database seeding completed successfully.");
  } catch (error) {
    console.error("[Seed] Seeding failed:", error.message);

    process.exitCode = 1;
  } finally {
    try {
      await disconnectDB();
    } catch (error) {
      console.error("[Seed] Database disconnection failed:", error.message);

      process.exitCode = 1;
    }
  }
};

await runSeed();
