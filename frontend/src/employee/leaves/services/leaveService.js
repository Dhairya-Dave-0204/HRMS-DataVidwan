import api from "@/core/services/apiClient";
import { application } from "@/employee/leaves/utils/leaveRequests";

function result({ data }, valid) {
  if (!data?.success || !data.data || !valid(data.data))
    throw new Error("Incomplete leave response");
  return data.data;
}

export async function getLeaveTypes({ signal } = {}) {
  return result(
    await api.get("/leaves/types", { signal }),
    (d) =>
      d.leaveTypes?.length && d.durationTypes?.length && d.policy && d.timezone,
  );
}

export async function getLeaveBalances(year, { signal } = {}) {
  return result(
    await api.get("/leaves/balances", { params: { year }, signal }),
    (d) =>
      (!year || d.year === year) &&
      Array.isArray(d.balances) &&
      d.summary &&
      d.eligibility,
  );
}

export async function previewLeave(form, { signal } = {}) {
  const payload = application(form);
  return result(
    await api.post("/leaves/preview", payload, { signal }),
    (d) =>
      ["startDate", "endDate", "durationType", "leaveType"].every(
        (k) => d[k] === payload[k],
      ) &&
      typeof d.canApply === "boolean" &&
      Array.isArray(d.conflicts) &&
      Array.isArray(d.chargeableDates) &&
      Array.isArray(d.excludedDays) &&
      Number.isFinite(Date.parse(d.serverTime)),
  );
}

export async function submitLeave(form) {
  return result(
    await api.post("/leaves", application(form)),
    (d) =>
      d.request?.status === "PENDING" &&
      d.request.year === Number(form.startDate.slice(0, 4)),
  );
}

export async function getLeaveHistory(
  { year, status, leaveType, page = 1, limit = 20 } = {},
  { signal } = {},
) {
  const params = { year, page, limit };
  if (status) params.status = status;
  if (leaveType) params.leaveType = leaveType;
  return result(
    await api.get("/leaves", { params, signal }),
    (d) =>
      (!year || d.year === year) &&
      Array.isArray(d.requests) &&
      d.pagination?.page === page &&
      Number.isSafeInteger(d.pagination.totalPages),
  );
}

function path(id) {
  if (!/^[a-f0-9]{24}$/i.test(id))
    throw new Error("Invalid request identifier");
  return "/leaves/" + id;
}

export async function getLeaveRequestById(id, { signal } = {}) {
  return result(
    await api.get(path(id), { signal }),
    (d) => d.request?.id === id && Array.isArray(d.request.chargeableDates),
  );
}

export async function cancelLeaveRequest(id) {
  return result(
    await api.patch(path(id) + "/cancel", {}),
    (d) => d.request?.id === id && d.request.status === "CANCELLED",
  );
}
