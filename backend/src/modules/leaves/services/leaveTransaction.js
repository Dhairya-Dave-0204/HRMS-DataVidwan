import mongoose from "mongoose";
import { ApiError } from "#src/utils/ApiError";

import { Employee } from "#src/modules/employees/models/employee.model";

export async function resolveEmployee(filter, session = null) {
  const fields = session
    ? "_id leaveCoordinationVersion"
    : "_id leaveStartDate";
  const employee = await Employee.findOne(filter)
    .select(fields)
    .session(session)
    .lean();
  if (!employee) throw new ApiError(404, "Employee not found.");
  if (!session) return employee;

  // Serialize Leave and Attendance writes before any eligibility, overlap or balance decisions.
  const version = employee.leaveCoordinationVersion;
  const legacy = !Object.hasOwn(employee, "leaveCoordinationVersion");
  if (
    !legacy &&
    (!Number.isSafeInteger(version) ||
      version < 0 ||
      version >= Number.MAX_SAFE_INTEGER)
  ) {
    throw new ApiError(500, "Invalid employee coordination version.");
  }
  const updated = await Employee.findOneAndUpdate(
    {
      ...filter,
      _id: employee._id,
      leaveCoordinationVersion: legacy ? { $exists: false } : version,
    },
    { $inc: { leaveCoordinationVersion: 1 } },
    { session, returnDocument: "after", timestamps: false },
  )
    .select("_id userId joiningDate attendanceStartDate leaveStartDate +leaveCoordinationVersion")
    .lean();
  if (
    !updated ||
    updated.leaveCoordinationVersion !== (legacy ? 1 : version + 1)
  ) {
    throw new ApiError(500, "Employee coordination failed.");
  }
  return updated;
}

export async function leaveTransaction(work) {
  let session;
  try {
    session = await mongoose.startSession();
    return await session.withTransaction(() => work(session), {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    // Let the driver finish its retries before sanitizing persistence failures.
    if (
      error.hasErrorLabel?.("UnknownTransactionCommitResult") ||
      error.hasErrorLabel?.("TransientTransactionError") ||
      [20, 263, 251].includes(error.code) ||
      (error.name === "MongoRuntimeError" &&
        /does not support sessions/i.test(error.message)) ||
      /Network|Timeout|ServerSelection|NotConnected|TopologyClosed|Transaction|Compatibility/.test(
        error.name,
      )
    ) {
      throw new ApiError(503, "Database transaction unavailable.");
    }
    throw new ApiError(500, "Database operation failed.");
  } finally {
    await session?.endSession();
  }
}
