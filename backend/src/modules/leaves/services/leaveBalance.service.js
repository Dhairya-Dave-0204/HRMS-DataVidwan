import { ApiError } from "#src/utils/ApiError";
import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";
import { unitsToDays, validBalance, validUnits } from "#src/modules/leaves/utils/leave.utils";

const counters = "allocatedUnits reservedUnits consumedUnits";
export const available = (row) => row.allocatedUnits - row.consumedUnits - row.reservedUnits;

export function publicBalance(row) {
  return {
    allocatedDays: unitsToDays(row.allocatedUnits),
    reservedDays: unitsToDays(row.reservedUnits),
    consumedDays: unitsToDays(row.consumedUnits),
    availableDays: unitsToDays(available(row)),
  };
}

export async function readBalance(identity, session) {
  const row = await LeaveBalance.findOne(identity).select(counters).session(session).lean();
  if (row && !validBalance(row)) throw new ApiError(500, "Invalid stored leave balance.");
  return row;
}

export function balanceConflict(row, units) {
  if (!row) return { code: "BALANCE_NOT_PROVISIONED", message: "Annual leave balance is not provisioned." };
  if (available(row) < units) {
    return { code: "INSUFFICIENT_BALANCE", message: "Insufficient available leave balance." };
  }
}

export async function reserveBalance(identity, before, units, session) {
  if (!session?.inTransaction() || !validUnits(units) || !units || !validBalance(before) ||
      units > available(before)) throw new ApiError(500, "Invalid reservation state.");

  // Match every counter used in the sufficiency check, including historical allocations.
  const { _id, allocatedUnits, reservedUnits, consumedUnits } = before;
  const after = await LeaveBalance.findOneAndUpdate(
    { ...identity, _id, allocatedUnits, reservedUnits, consumedUnits },
    { $inc: { reservedUnits: units } },
    { session, returnDocument: "after" },
  ).select(counters).lean();
  if (!after) {
    const conflict = balanceConflict(await readBalance(identity, session), units);
    if (conflict) throw new ApiError(409, conflict.message, [conflict]);
    throw new ApiError(500, "Unexpected balance state change.");
  }
  if (!validBalance(after) || after.reservedUnits !== reservedUnits + units ||
      after.allocatedUnits !== allocatedUnits || after.consumedUnits !== consumedUnits) {
    throw new ApiError(500, "Reservation verification failed.");
  }
  return after;
}
