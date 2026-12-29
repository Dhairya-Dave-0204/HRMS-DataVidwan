import { ApiError } from "#src/utils/ApiError";

import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";

import {
  unitsToDays,
  validBalance,
  validUnits,
} from "#src/modules/leaves/utils/leave.utils";

const counters = "allocatedUnits reservedUnits consumedUnits";
export const available = (row) =>
  row.allocatedUnits - row.consumedUnits - row.reservedUnits;

export function publicBalance(row) {
  return {
    allocatedDays: unitsToDays(row.allocatedUnits),
    reservedDays: unitsToDays(row.reservedUnits),
    consumedDays: unitsToDays(row.consumedUnits),
    availableDays: unitsToDays(available(row)),
  };
}

export async function readBalance(identity, session) {
  const row = await LeaveBalance.findOne(identity)
    .select(counters)
    .session(session)
    .lean();
  if (row && !validBalance(row))
    throw new ApiError(500, "Invalid stored leave balance.");
  return row;
}

export function balanceConflict(row, units) {
  if (!row)
    return {
      code: "BALANCE_NOT_PROVISIONED",
      message: "Annual leave balance is not provisioned.",
    };
  if (available(row) < units) {
    return {
      code: "INSUFFICIENT_BALANCE",
      message: "Insufficient available leave balance.",
    };
  }
}

export async function reserveBalance(identity, before, units, session) {
  if (
    !session?.inTransaction() ||
    !validUnits(units) ||
    !units ||
    !validBalance(before) ||
    units > available(before)
  )
    throw new ApiError(500, "Invalid reservation state.");

  // Match every counter used in the sufficiency check, including historical allocations.
  const { _id, allocatedUnits, reservedUnits, consumedUnits } = before;
  const after = await LeaveBalance.findOneAndUpdate(
    { ...identity, _id, allocatedUnits, reservedUnits, consumedUnits },
    { $inc: { reservedUnits: units } },
    { session, returnDocument: "after" },
  )
    .select(counters)
    .lean();
  if (!after) {
    const conflict = balanceConflict(
      await readBalance(identity, session),
      units,
    );
    if (conflict) throw new ApiError(409, conflict.message, [conflict]);
    throw new ApiError(500, "Unexpected balance state change.");
  }
  if (
    !validBalance(after) ||
    after.reservedUnits !== reservedUnits + units ||
    after.allocatedUnits !== allocatedUnits ||
    after.consumedUnits !== consumedUnits
  ) {
    throw new ApiError(500, "Reservation verification failed.");
  }
  return after;
}

async function settleReservation(identity, before, units, consume, session) {
  if (
    !session?.inTransaction() ||
    !before ||
    !validBalance(before) ||
    !validUnits(units) ||
    !units ||
    before.reservedUnits < units
  ) {
    throw new ApiError(500, "Invalid leave reservation.");
  }
  const { _id, allocatedUnits, reservedUnits, consumedUnits } = before;
  const increments = { reservedUnits: -units };
  if (consume) increments.consumedUnits = units;
  const row = await LeaveBalance.findOneAndUpdate(
    { ...identity, _id, allocatedUnits, reservedUnits, consumedUnits },
    { $inc: increments },
    { session, returnDocument: "after" },
  )
    .select(counters)
    .lean();
  if (
    !row ||
    !row._id.equals(_id) ||
    !validBalance(row) ||
    row.allocatedUnits !== allocatedUnits ||
    row.reservedUnits !== reservedUnits - units ||
    row.consumedUnits !== consumedUnits + (consume ? units : 0)
  ) {
    throw new ApiError(500, "Leave reservation update failed.");
  }
  return row;
}

export const releaseReservedLeaveUnits = (identity, row, units, session) =>
  settleReservation(identity, row, units, false, session);

export const consumeReservedLeaveUnits = (identity, row, units, session) =>
  settleReservation(identity, row, units, true, session);
