import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";

const vite = await createServer({
  devtools: false,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const load = path => vite.ssrLoadModule("@/employee/leaves/" + path);
const { default: api } = await vite.ssrLoadModule("@/core/services/apiClient.js");
const service = await load("services/leaveService.js");
const { validation, application, canSubmit, canCancel, updateFilters, leaveError, conflictText } =
  await load("utils/leaveRequests.js");
const { LeaveForm, LeaveSummary, LeaveHistory, LeaveBalanceTable } = await load("components/leaveComponent.index.js");
const { default: Preview } = await load("components/LeavePreview.jsx");
const { default: State } = await load("components/LeaveState.jsx");
const { getDashboardSections } = await vite.ssrLoadModule("@/employee/dashboard/config/dashboard.config.js");
const id = "0123456789abcdef01234567";
const today = "2027-01-04";
const config = {
  timezone: "Asia/Kolkata", leaveCycle: "CALENDAR_YEAR",
  leaveTypes: ["CASUAL","SICK","EARNED","UNPAID"].map((code, index) => ({
    code, name: code + " Leave", isPaid: index !== 3, annualEntitlementDays: [10,5,5,null][index],
  })),
  durationTypes: ["FULL_DAY", "FIRST_HALF", "SECOND_HALF"],
  policy: { maxRequestCalendarDays: 30, maxAdvanceDays: 365, allowHalfDay: true,
    allowBackdatedRequests: false, allowCrossYearRequests: false },
};
const form = { leaveType: "CASUAL", startDate: today, endDate: today, durationType: "FIRST_HALF", reason: "Family event" };
const preview = { ...form, canApply: true, conflicts: [], isPaid: true, chargeableDays: 0.5,
  calendarDays: 1, chargeableDates: [{ date: today, days: 0.5 }], excludedDays: [],
  serverTime: today + "T06:00:00Z", balance: { availableAfterSubmissionDays: 4.5 } };
const request = { ...form, id, year: 2027, status: "PENDING", totalDays: 0.5, chargeableDates: preview.chargeableDates };
const balances = {
  year: 2027, eligibility: { isConfigured: true, leaveStartDate: "2027-02-01" },
  balances: [{ name: "Casual Leave", leaveType: "CASUAL", isPaid: true, isProvisioned: true,
    allocatedDays: 8, reservedDays: 0.5, consumedDays: 2, availableDays: 5.5 },
    { name: "Unpaid", leaveType: "UNPAID", isPaid: false, isProvisioned: null, availableDays: null }],
  summary: { isFullyProvisioned: true, totalAllocatedDays: 18, totalReservedDays: 0.5,
    totalConsumedDays: 2, totalAvailableDays: 15.5 },
};
const history = { year: 2027, requests: [request], pagination: { page: 2, limit: 20, totalRequests: 21, totalPages: 2 } };
const filters = { year: 2027, page: 2, status: "PENDING", leaveType: "CASUAL", limit: 20 };
const envelope = data => ({ data: { data, success: true } });

for (const [name, method, path, args, response, body, params] of [
  ["getLeaveTypes", "get", "/types", [], config],
  ["getLeaveBalances", "get", "/balances", [2027], balances, undefined, { year: 2027 }],
  ["getLeaveHistory", "get", "", [{ ...filters, employeeId: "omit" }], history, undefined, filters],
  ["getLeaveRequestById", "get", "/" + id, [id], { request }],
  ["previewLeave", "post", "/preview", [{ ...form, employeeId: "omit", reason: " Family event " }], preview, form],
  ["submitLeave", "post", "", [{ ...form, totalUnits: 1, status: "APPROVED" }], { request }, form],
  ["cancelLeaveRequest", "patch", "/" + id + "/cancel", [id], { request: { ...request, status: "CANCELLED" } }, {}],
]) {
  test(name + " uses authenticated client with whitelisted fields", async () => {
    const { signal } = new AbortController();
    api.defaults.adapter = async req => {
      assert.equal(req.method, method);
      assert.equal(req.url, "/leaves" + path);
      assert.deepEqual(req.params, params);
      assert.deepEqual(req.data && JSON.parse(req.data), body);
      if (method === "get" || path === "/preview") assert.equal(req.signal, signal);
      return envelope(response);
    };
    assert.deepEqual(await service[name](...args, { signal }), response);
  });
}

test("default history, cancelled record retention and server pagination reset", async () => {
  api.defaults.adapter = async req => {
    assert.deepEqual(req.params, { year: undefined, page: 1, limit: 20 });
    return envelope({ ...history, requests: [{ ...request, status: "CANCELLED" }],
      pagination: { ...history.pagination, page: 1 } });
  };
  assert.equal((await service.getLeaveHistory()).requests[0].status, "CANCELLED");
  for (const patch of [{ year: 2028 }, { status: "APPROVED" }, { leaveType: "SICK" }])
    assert.equal(updateFilters(filters, patch).page, 1);
  assert.equal(updateFilters(filters, { page: 3 }).page, 3);
});

test("reject mismatched identity, year, stale page and preview range", async () => {
  api.defaults.adapter = async () => envelope({ ...history, ...preview, request });
  await assert.rejects(service.getLeaveRequestById("bad"));
  await assert.rejects(service.getLeaveRequestById("f".repeat(24)));
  await assert.rejects(service.getLeaveBalances(2026));
  await assert.rejects(service.getLeaveHistory({ year: 2027, page: 1 }));
  await assert.rejects(service.previewLeave({ ...form, startDate: "2027-02-02" }));
});

test("out-of-order preview abort never restores eligibility", async () => {
  let release;
  api.defaults.adapter = () => new Promise(resolve => { release = resolve; });
  const controller = new AbortController();
  const old = service.previewLeave(form, { signal: controller.signal });
  controller.abort();
  api.defaults.adapter = async () => envelope({ ...preview, canApply: false });
  const latest = await service.previewLeave(form);
  release(envelope(preview));
  await assert.rejects(old, { code: "ERR_CANCELED" });
  assert.equal(latest.canApply, false);
});

test("failed and ambiguous mutations never retry", async () => {
  for (const operation of [() => service.submitLeave(form), () => service.cancelLeaveRequest(id)]) {
    let attempts = 0;
    api.defaults.adapter = async () => { attempts++; throw new Error("offline"); };
    await assert.rejects(operation(), /offline/);
    assert.equal(attempts, 1);
  }
  assert.match(leaveError({}, true), /could not confirm/);
  assert.match(leaveError({ response: { status: 503 } }, true), /history/);
  assert.match(leaveError({ response: { status: 404 } }), /unavailable/);
  assert.match(leaveError({ response: { status: 409, data: { errors: [{ code: "LEAVE_REQUEST_NOT_PENDING" }] } } }), /no longer pending/);
});

test("UNPAID submission and cancellation accept null balances", async () => {
  const unpaid = { ...request, leaveType: "UNPAID", isPaid: false };
  api.defaults.adapter = async req => envelope({ balance: null,
    request: { ...unpaid, status: req.method === "patch" ? "CANCELLED" : "PENDING" } });
  assert.equal((await service.submitLeave(unpaid)).balance, null);
  assert.equal((await service.cancelLeaveRequest(id)).balance, null);
});

for (const [field, value] of [["leaveType",""],["leaveType","OTHER"],["durationType",""],["startDate",""],
  ["endDate","2027-02-29"],["startDate","2027-01-03"],["endDate","2027-01-05"],
  ["reason","    "],["reason","1234"],["reason","x".repeat(501)]]) {
  test("invalid " + field + " " + String(value).slice(0,12), () => {
    assert.ok(validation({ ...form, [field]: value }, config, today));
  });
}

test("policy boundaries, single halves, inclusive dates, advance limit and UNPAID", () => {
  const check = (startDate, endDate) => validation({ ...form, durationType: "FULL_DAY", startDate, endDate }, config, today);
  assert.ok(check("2027-01-05", today));
  assert.ok(check("2027-12-31","2028-01-01"));
  assert.equal(check(today,"2027-02-02"), "");
  assert.ok(check(today,"2027-02-03"));
  assert.equal(check("2028-01-04","2028-01-04"), "");
  assert.ok(check("2028-01-04","2028-01-05"));
  assert.equal(validation({ ...form, leaveType: "UNPAID", durationType: "SECOND_HALF" }, config, today), "");
});

test("submission requires exact current payload, day and conflict-free positive preview", () => {
  const current = { date: today, result: preview, key: JSON.stringify(application(form)) };
  assert.ok(canSubmit(current, form, today));
  assert.ok(!canSubmit(null, form, today));
  for (const key of Object.keys(form)) assert.ok(!canSubmit(current, { ...form, [key]: "changed" }, today));
  assert.ok(!canSubmit(current, form, "2027-01-05"));
  assert.ok(!canSubmit({ ...current, result: { ...preview, conflicts: [{}] } }, form, today));
  assert.ok(!canSubmit({ ...current, result: { ...preview, canApply: false } }, form, today));
});

test("configuration, disabled initial submit, balances, null counters and eligibility", () => {
  const html = render(h(LeaveForm, { config, today }));
  for (const type of config.leaveTypes) assert.ok(html.includes(type.name));
  assert.match(html, /disabled=""[^>]*>Submit Leave Request/);
  assert.match(render(h(LeaveSummary, { summary: balances.summary })), /15.5 days/);
  const table = data => render(h(LeaveBalanceTable, { data, today }));
  assert.match(table(balances), /Eligibility begins 2027-02-01/);
  assert.match(table(balances), /8 days/);
  assert.match(table(balances), /5.5 days/);
  assert.match(table(balances), /No fixed entitlement/);
  const partial = table({ ...balances, eligibility: { isConfigured: false }, summary: { isFullyProvisioned: false },
    balances: [{ ...balances.balances[0], availableDays: null, isProvisioned: false }] });
  assert.match(partial, /Not provisioned/);
  assert.match(partial, /Unavailable/);
  assert.match(partial, /not been configured/);
  assert.doesNotMatch(partial, /0 days/);
});

test("server exclusions, projected balance and multiple conflict messages", () => {
  const html = render(h(Preview, { result: { ...preview, canApply: false,
    excludedDays: [{ date: today, reason: "HOLIDAY", holiday: { name: "Festival" } },
      { date: "2027-01-09", reason: "WEEKLY_OFF" }],
    conflicts: ["INSUFFICIENT_BALANCE","OVERLAPPING_LEAVE","ATTENDANCE_EXISTS","LEAVE_NOT_CONFIGURED"]
      .map(code => ({ code, message: "Conflict " + code })) } }));
  for (const text of ["Festival","Weekly Off","4.5 days","INSUFFICIENT_BALANCE","OVERLAPPING_LEAVE","ATTENDANCE_EXISTS","LEAVE_NOT_CONFIGURED"])
    assert.ok(html.includes(text));
  assert.match(conflictText({ code: "unknown" }), /unavailable/);
  assert.match(conflictText({ code: "BALANCE_NOT_PROVISIONED" }), /balance/);
});

test("history paging, terminal statuses and cancellation permission", () => {
  for (const status of ["PENDING", "APPROVED", "REJECTED", "CANCELLED"]) {
    const row = { ...request, status };
    const html = render(h(LeaveHistory, { filters, resource: { data: { ...history, requests: [row] } } }));
    assert.match(html, /Page 2 of 2/);
    assert.match(html, /View details/);
    assert.ok(!html.includes(id));
    assert.equal(canCancel(row, true), status === "PENDING");
    assert.equal(canCancel(row, false), false);
  }
});

test("empty filtered history, independent errors and dashboard permission scope", () => {
  const empty = { ...history, requests: [], pagination: { ...history.pagination, totalPages: 0 } };
  assert.match(render(h(LeaveHistory, { filters, resource: { data: empty } })), /match these filters/);
  assert.match(render(h(State, { name: "balances", resource: { error: "offline" } })), /Retry balances/);
  const card = resource => getDashboardSections(today, resource).find(item => item.id === "leave-balance");
  assert.equal(card(null), undefined);
  assert.equal(card({ data: balances }).metric, "15.5 days");
  assert.equal(card({ data: balances }).items.length, 1);
});
