import { ApiError } from "#src/utils/ApiError";
import { LEAVE_CONFIG as policy } from "#src/config/leave";
import { LEAVE_TYPES, PAID_LEAVE_TYPES } from "#src/constants/leaveTypes";

import { isCanonicalDate } from "#src/modules/attendance/utils/attendance.utils";

import { LeaveBalance } from "#src/modules/leaves/models/leaveBalance.model";
import { LeaveRequest } from "#src/modules/leaves/models/leaveRequest.model";
import { resolveEmployee } from "#src/modules/leaves/services/leaveTransaction";
import { publicBalance } from "#src/modules/leaves/services/leaveBalance.service";

import {
  unitsToDays,
  validBalance,
} from "#src/modules/leaves/utils/leave.utils";

import {
  dateKey,
  publicCharges,
} from "#src/modules/leaves/utils/leaveCalculation";

const empty = {
  allocatedDays: null,
  reservedDays: null,
  consumedDays: null,
  availableDays: null,
};

export async function annualBalances(userId, { year }) {
  const { _id: employeeId, leaveStartDate } = await resolveEmployee({ userId });
  if (leaveStartDate != null && !isCanonicalDate(leaveStartDate)) {
    throw new ApiError(500, "Invalid stored eligibility.");
  }
  const rows = await LeaveBalance.find({
    employeeId,
    year,
    leaveType: { $in: PAID_LEAVE_TYPES },
  })
    .select("leaveType allocatedUnits reservedUnits consumedUnits -_id")
    .limit(PAID_LEAVE_TYPES.length + 1)
    .lean();
  const byType = new Map();
  const totals = { allocatedUnits: 0, reservedUnits: 0, consumedUnits: 0 };
  for (const row of rows) {
    if (
      !validBalance(row) ||
      byType.has(row.leaveType) ||
      !PAID_LEAVE_TYPES.includes(row.leaveType)
    ) {
      throw new ApiError(500, "Invalid annual balances.");
    }
    byType.set(row.leaveType, row);
    for (const key of Object.keys(totals)) totals[key] += row[key];
    if (!validBalance(totals))
      throw new ApiError(500, "Annual balance overflow.");
  }
  const balances = Object.values(LEAVE_TYPES).map((leaveType) => {
    const { name, isPaid } = policy.leaveTypes[leaveType];
    const row = byType.get(leaveType);
    return {
      leaveType,
      name,
      isPaid,
      isProvisioned: isPaid ? Boolean(row) : null,
      ...(row ? publicBalance(row) : empty),
    };
  });
  const isFullyProvisioned = rows.length === PAID_LEAVE_TYPES.length;
  const sum = isFullyProvisioned ? publicBalance(totals) : empty;
  return {
    year,
    timezone: policy.timezone,
    balances,
    eligibility: {
      leaveStartDate: leaveStartDate == null ? null : dateKey(leaveStartDate),
      isConfigured: leaveStartDate != null,
    },
    summary: {
      isFullyProvisioned,
      totalAllocatedDays: sum.allocatedDays,
      totalReservedDays: sum.reservedDays,
      totalConsumedDays: sum.consumedDays,
      totalAvailableDays: sum.availableDays,
    },
  };
}

const fields =
  "_id leaveType year startDate endDate durationType totalUnits policySnapshot.isPaid " +
  "status reason createdAt updatedAt reviewedAt cancelledAt";

export function publicRequest(row, detailed = true) {
  return {
    id: String(row._id),
    leaveType: row.leaveType,
    year: row.year,
    startDate: dateKey(row.startDate),
    endDate: dateKey(row.endDate),
    durationType: row.durationType,
    totalDays: unitsToDays(row.totalUnits),
    isPaid: row.policySnapshot.isPaid,
    status: row.status,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    ...(detailed && {
      chargeableDates: publicCharges(row.chargeableDates),
      reviewRemarks: row.reviewRemarks ?? null,
    }),
  };
}

export async function leaveHistory(
  userId,
  { year, status, leaveType, page, limit },
) {
  const { _id: employeeId } = await resolveEmployee({ userId });
  const filter = { employeeId, year };
  if (status) filter.status = status;
  if (leaveType) filter.leaveType = leaveType;
  const totalRequests = await LeaveRequest.countDocuments(filter);
  const rows = await LeaveRequest.find(filter)
    .select(fields)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
  return {
    year,
    requests: rows.map((row) => publicRequest(row, false)),
    pagination: {
      page,
      limit,
      totalRequests,
      totalPages: Math.ceil(totalRequests / limit),
    },
  };
}

export async function requestDetails(userId, id) {
  const { _id: employeeId } = await resolveEmployee({ userId });
  const row = await LeaveRequest.findOne({ _id: id, employeeId })
    .select(fields + " chargeableDates reviewRemarks")
    .lean();
  if (!row) throw new ApiError(404, "Leave request not found.");
  return { request: publicRequest(row) };
}
