import api from "@/core/services/apiClient";
import { keys } from "../utils/reports";
const path = "/work-reports";
const validId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);
const dateKey = (date) =>
  typeof date === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;
function check(value) {
  if (!value) throw new Error("Invalid work report response");
}
function data(response) {
  check(response.data?.success && response.data.data);
  return response.data.data;
}
function report(row) {
  check(
    validId(row?.id) &&
      dateKey(row.reportDate) &&
      ["DRAFT", "SUBMITTED"].includes(row.status) &&
      Number.isSafeInteger(row.version) &&
      row.version >= 0 &&
      keys.every((k) => typeof row[k] === "string"),
  );
  return row;
}
export async function getTodayWorkReport({ signal } = {}) {
  const d = data(await api.get(path + "/today", { signal }));
  check(
    dateKey(d.date) &&
      d.timezone === "Asia/Kolkata" &&
      Number.isFinite(Date.parse(d.serverTime)),
  );
  if (d.report !== null)
    check(
      report(d.report).reportDate === d.date && d.status === d.report.status,
    );
  else
    check(["NOT_ELIGIBLE", "NOT_REQUIRED", "NOT_STARTED"].includes(d.status));
  return { ...d, receivedAt: performance.now() };
}
export async function getWorkReportHistory(
  { year, month, status, page = 1, limit = 20 } = {},
  { signal } = {},
) {
  const params = { page, limit };
  if (year) params.year = year;
  if (month) params.month = month;
  if (status) params.status = status;
  const result = data(await api.get(path, { params, signal }));
  check(
    Array.isArray(result.reports) &&
      result.reports.every((r) => validId(r.id) && dateKey(r.reportDate)) &&
      Number.isSafeInteger(result.pagination?.totalPages) &&
      result.pagination.page === page,
  );
  return result;
}
export async function getWorkReportById(id, { signal } = {}) {
  check(validId(id));
  const result = data(await api.get(path + "/" + id, { signal }));
  check(
    report(result.report).id === id &&
      result.availability &&
      dateKey(result.today),
  );
  return result;
}
export async function createWorkReport(date, sections) {
  const row = report(
    data(
      await api.post(path, {
        reportDate: date,
        ...Object.fromEntries(keys.map((k) => [k, sections[k]])),
      }),
    ).report,
  );
  check(row.status === "DRAFT" && row.reportDate === date);
  return row;
}
export async function updateWorkReport(id, version, sections) {
  check(validId(id));
  const changed = Object.fromEntries(
    keys.filter((k) => Object.hasOwn(sections, k)).map((k) => [k, sections[k]]),
  );
  const row = report(
    data(await api.patch(path + "/" + id, { version, ...changed })).report,
  );
  check(row.id === id && row.status === "DRAFT" && row.version === version + 1);
  return row;
}
export async function submitWorkReport(id, version) {
  check(validId(id));
  const row = report(
    data(await api.post(path + "/" + id + "/submit", { version })).report,
  );
  check(
    row.id === id && row.status === "SUBMITTED" && row.version === version + 1,
  );
  return row;
}

export async function lookupReport(date, { signal } = {}) {
  // A calendar month contains at most 31 own reports across two 20-row pages.
  const filter = {
    year: Number(date.slice(0, 4)),
    month: Number(date.slice(5, 7)),
    limit: 20,
  };
  for (let page = 1; page <= 2; page++) {
    const { pagination, reports } = await getWorkReportHistory(
      { ...filter, page },
      { signal },
    );
    const found = reports.find((r) => r.reportDate === date);
    if (found) {
      const detail = await getWorkReportById(found.id, { signal });
      check(detail.report.reportDate === date);
      return detail;
    }
    if (
      page >= pagination.totalPages &&
      (page - 1) * filter.limit + reports.length >= pagination.totalReports
    )
      return { report: null, availability: null };
  }
  throw Error("Incomplete monthly lookup");
}
