import { Buffer } from "node:buffer";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { MemoryRouter } from "react-router-dom";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";

const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const load = (file) => vite.ssrLoadModule("@/employee/" + file);
const { default: api } = await vite.ssrLoadModule("@/core/services/apiClient");
const { PERMISSIONS: p } = await vite.ssrLoadModule(
  "@/core/authorization/permissions",
);
const service = await load("daily-work-report/services/workReportService");
const { clockOut } = await load("attendance/services/attendanceService");
const clock = await load("attendance/utils/reportClock");
const u = await load("daily-work-report/utils/reports");
const { default: Form, ReportContent } = await load(
  "daily-work-report/components/ReportForm",
);
const { default: Editor } = await load(
  "daily-work-report/components/ReportEditor",
);
const user = { permissions: Object.values(p) };
const date = "2027-01-01",
  id = "a".repeat(24);
const empty = u.fields();
const values = { ...empty, completedTasks: "Progress" };
const draft = { ...values, id, version: 0, status: "DRAFT", reportDate: date };
const submitted = {
  ...draft,
  version: 1,
  status: "SUBMITTED",
  submittedAt: date + "T04:00:00Z",
};
const today = {
  date,
  timezone: "Asia/Kolkata",
  serverTime: date + "T11:00:00Z",
  status: "DRAFT",
  report: draft,
  receivedAt: performance.now(),
};
const active = {
  ...today,
  attendance: { id: "session", clockInAt: date + "T04:00:00Z" },
  status: "CLOCKED_IN",
  canClockOut: true,
};
function session(row) {
  return {
    ...active,
    workReport: {
      requiredForClockOut: true,
      status: row?.status ?? "NOT_STARTED",
      reportId: row?.id ?? null,
      version: row?.version ?? null,
      requirementSatisfied: row?.status === "SUBMITTED",
    },
  };
}
const details = (report) => ({
  ...today,
  report,
  attendanceStatus: "CLOCKED_IN",
  canUpdateDraft: false,
  canCreateDraft: false,
});
const envelope = (data) => ({ data: { success: true, data } });
const { signal } = new AbortController();

test("today, explicit creation, versioned clearing and submission use only contract fields", async () => {
  const requests = [];
  api.defaults.adapter = async (req) => {
    requests.push([req.method, req.url, req.data && JSON.parse(req.data)]);
    if (req.method === "get") {
      assert.equal(req.signal, signal);
      return envelope(today);
    }
    return envelope({
      report: [
        draft,
        { ...draft, version: 1, completedTasks: "" },
        { ...submitted, version: 2 },
      ][requests.length - 2],
    });
  };
  assert.equal((await service.getTodayWorkReport({ signal })).report.id, id);
  const created = await service.createWorkReport(date, {
    ...values,
    employeeId: "ignored",
  });
  const updated = await service.updateWorkReport(created.id, created.version, {
    ...u.changes(empty, created),
    status: "ignored",
  });
  await service.submitWorkReport(updated.id, updated.version);
  assert.deepEqual(requests, [
    ["get", "/work-reports/today", undefined],
    ["post", "/work-reports", { reportDate: date, ...values }],
    ["patch", "/work-reports/" + id, { version: 0, completedTasks: "" }],
    ["post", "/work-reports/" + id + "/submit", { version: 1 }],
  ]);
});
test("historical lookup reaches page two and fetches details with cancellation", async () => {
  const pages = [];
  api.defaults.adapter = async (req) => {
    assert.equal(req.signal, signal);
    if (req.url === "/work-reports/" + id)
      return envelope({ report: draft, availability: {}, today: date });
    assert.equal(req.url, "/work-reports");
    const { page } = req.params;
    assert.deepEqual(req.params, { limit: 20, year: 2027, month: 1, page });
    pages.push(page);
    return envelope({
      reports: page === 2 ? [draft] : [],
      pagination: { page, totalPages: 2, totalReports: 21 },
    });
  };
  assert.equal((await service.lookupReport(date, { signal })).report.id, id);
  assert.deepEqual(pages, [1, 2]);
});
test("history filters, empty result, incomplete lookup and failed reads", async () => {
  const params = { year: 2027, month: 1, page: 1, limit: 10, status: "DRAFT" };
  api.defaults.adapter = async (req) => {
    assert.deepEqual(req.params, params);
    return envelope({
      reports: [],
      pagination: { page: 1, totalPages: 0, totalReports: 0 },
    });
  };
  assert.deepEqual(
    (await service.getWorkReportHistory({ ...params, owner: id })).reports,
    [],
  );
  api.defaults.adapter = async () =>
    envelope({
      reports: [],
      pagination: { page: 1, totalPages: 1, totalReports: 1 },
    });
  await assert.rejects(service.lookupReport(date));
  api.defaults.adapter = async () => {
    throw Error("offline");
  };
  await assert.rejects(service.lookupReport(date), /offline/);
});
test("draft and final validation, UTF-16 limits and clearing", () => {
  assert.deepEqual(u.validate(empty), {});
  assert.ok(u.validate({ ...empty, challenges: "  " }, true).form);
  assert.deepEqual(u.validate(values, true), {});
  const full = Object.fromEntries(u.keys.map((k) => [k, "😀".repeat(1000)]));
  assert.deepEqual(u.validate(full, true), {});
  assert.ok(
    u.validate({ ...full, challenges: full.challenges + "x" }).challenges,
  );
  assert.deepEqual(u.changes(empty, draft), { completedTasks: "" });
  assert.ok(!u.sameVersion(draft, { ...draft, version: 1 }));
  assert.ok(!u.sameContent(draft, empty));
});
test("organization date, leap day and year boundaries", () => {
  assert.deepEqual(u.calendarWindow(date), [
    date,
    "2026-12-31",
    "2026-12-30",
    "2026-12-29",
  ]);
  assert.equal(u.calendarWindow("2024-03-01")[1], "2024-02-29");
  assert.equal(
    u.currentDate({ ...today, serverTime: "2026-12-31T18:30:00Z" }),
    date,
  );
  assert.ok(!u.calendarWindow(date).includes("2027-01-02"));
  assert.ok(!u.calendarWindow(date).includes("2026-12-28"));
});
test("four labelled fields and escaped feedback without reviewer identity", () => {
  const html = render(h(Form, { values }));
  assert.equal(html.match(/maxlength="2000"/gi).length, 4);
  assert.equal(html.match(/<label/g).length, 4);
  const detail = render(
    h(ReportContent, {
      row: {
        ...submitted,
        managerFeedback: {
          remarks: "<note>",
          reviewedAt: today.serverTime,
          reviewedBy: "secret",
        },
      },
    }),
  );
  assert.match(detail, /&lt;note&gt;/);
  assert.doesNotMatch(detail, /secret|textarea/);
});
test("editor requires server flags and exact permissions and blocks active independent submission", () => {
  function view(
    row,
    permissions,
    attendanceStatus = "COMPLETED",
    canUpdateDraft = true,
  ) {
    const source = {
      data: {
        row,
        date,
        today: { ...today, attendanceStatus },
        permissions: {
          canCreateDraft: true,
          canUpdateDraft,
          canSubmitIndependently: true,
        },
      },
    };
    return render(
      h(MemoryRouter, null, h(Editor, { source, user: { permissions } })),
    );
  }
  const create = [p.WORK_REPORT_READ_OWN, p.WORK_REPORT_CREATE_OWN];
  assert.match(view(null, create), /Save Draft/);
  assert.doesNotMatch(view(null, create), /Submit Report/);
  assert.doesNotMatch(view(draft, create), /Save Draft/);
  assert.doesNotMatch(
    view(draft, user.permissions, "COMPLETED", false),
    /Save Draft/,
  );
  assert.match(view(draft, user.permissions), /Submit Report/);
  assert.match(
    view(draft, user.permissions, "CLOCKED_IN").replace(/<a .*?<\/a>/g, ""),
    /disabled=""[^>]*>Submit Report/,
  );
  assert.doesNotMatch(
    view(submitted, user.permissions),
    /textarea|Save Draft|Submit Report/,
  );
  assert.ok(!u.allowed(user, draft, { canSubmitIndependently: false }).submit);
});
test("safe failures and dashboard statuses", () => {
  for (const status of [400, 403, 409, 413, 503])
    assert.doesNotMatch(
      u.problem({ response: { status, data: { message: "secret" } } }),
      /secret/,
    );
  for (const status of [
    "NOT_STARTED",
    "DRAFT",
    "SUBMITTED",
    "NOT_REQUIRED",
    "NOT_ELIGIBLE",
  ])
    assert.notEqual(u.dashboardState({ status }), "Unavailable");
  assert.equal(u.dashboardState(null), "Unavailable");
});
test("legacy and optional clock-out remain bodyless and skip reporting checks", async () => {
  for (const data of [
    active,
    {
      ...active,
      workReport: { requiredForClockOut: false, status: "NOT_REQUIRED" },
    },
  ]) {
    assert.equal(clock.requirement(data), false);
    api.defaults.adapter = async (req) => {
      assert.equal(req.data, undefined);
      return envelope({});
    };
    await clockOut(clock.buildClockOut(data, data, null, {}, null, null));
  }
  assert.throws(() =>
    clock.requirement({
      workReport: { requiredForClockOut: true, status: "UNAVAILABLE" },
    }),
  );
});
for (const row of [null, draft, submitted])
  test(
    "one combined clock-out for " + (row?.status ?? "new report"),
    async () => {
      const a = session(row);
      const body = clock.buildClockOut(a, a, details(row), user, row, {
        ...values,
        employeeId: "ignored",
      });
      const expected = {
        reportId: row?.id ?? null,
        expectedVersion: row?.version ?? null,
      };
      if (row !== submitted) Object.assign(expected, values);
      let calls = 0;
      api.defaults.adapter = async (req) => {
        calls++;
        assert.equal(req.url, "/attendance/clock-out");
        assert.equal(req.method, "post");
        assert.deepEqual(JSON.parse(req.data), { workReport: expected });
        return envelope({});
      };
      await clockOut(body);
      assert.equal(calls, 1);
    },
  );
test("session, permissions, version and midnight checks prevent stale writes", () => {
  const a = session(draft);
  const build = (other, report = draft, actor = user) =>
    clock.buildClockOut(a, other, details(report), actor, draft, values);
  assert.throws(() => build(a, draft, { permissions: [] }));
  assert.throws(() =>
    build(session({ ...draft, version: 2 }), { ...draft, version: 2 }),
  );
  assert.throws(() => build(session(null)));
  assert.throws(() => build({ ...a, canClockOut: false }));
  assert.throws(() =>
    build({ ...a, attendance: { ...a.attendance, id: "different" } }),
  );
  assert.throws(() => build({ ...a, serverTime: date + "T18:30:00Z" }));
  assert.throws(() => build({ ...a, date: "2027-01-02" }));
});
test("ambiguous clock-out needs completed session and consistent submitted evidence", () => {
  const a = session(draft);
  const done = { ...session(submitted), status: "COMPLETED" };
  assert.ok(clock.reconciled(a, done, details(submitted)));
  assert.ok(!clock.reconciled(a, done, details(draft)));
  assert.ok(!clock.reconciled(a, a, details(submitted)));
  assert.ok(!clock.reconciled(a, done, null));
});
test("all three committed responses require the correct operation, identity, version and timestamp", () => {
  for (const row of [null, draft, submitted]) {
    const original = session(row);
    const clockOutAt = today.serverTime;
    const report = {
      ...submitted,
      version: row ? 1 : 0,
      submittedAt: row === submitted ? submitted.submittedAt : clockOutAt,
    };
    const operation =
      row === submitted
        ? "ALREADY_SUBMITTED"
        : row
          ? "FINALIZED_DRAFT"
          : "CREATED_AND_SUBMITTED";
    const result = {
      ...active,
      status: "COMPLETED",
      dayType: "WORKING_DAY",
      leave: null,
      canClockOut: false,
      canClockIn: false,
      isEligible: true,
      attendance: {
        ...active.attendance,
        isLate: false,
        clockOutAt,
        classification: "PRESENT",
        workingDurationSeconds: 25200,
      },
      workReport: {
        operation,
        requiredForClockOut: true,
        requirementSatisfied: true,
        report,
      },
    };
    assert.equal(
      clock.completion(original, result, row).attendance.workingDurationSeconds,
      25200,
    );
    assert.throws(() =>
      clock.completion(
        original,
        {
          ...result,
          workReport: { ...result.workReport, operation: "UNKNOWN" },
        },
        row,
      ),
    );
    assert.throws(() =>
      clock.completion(
        original,
        {
          ...result,
          workReport: {
            ...result.workReport,
            report: { ...report, version: 9 },
          },
        },
        row,
      ),
    );
  }
});
test("submitted reuse requires read and clock permissions while drafts also require update and submit", () => {
  const reader = {
    permissions: [p.ATTENDANCE_CREATE_OWN, p.WORK_REPORT_READ_OWN],
  };
  assert.ok(u.clockAccess(reader, submitted));
  assert.ok(!u.clockAccess(reader, null));
  assert.ok(!u.clockAccess(reader, draft));
  assert.ok(
    !u.clockAccess({ permissions: [p.WORK_REPORT_READ_OWN] }, submitted),
  );
});
test("stale updates, duplicate creation and failed independent submission never retry automatically", async () => {
  let calls = 0;
  api.defaults.adapter = async () => {
    calls++;
    throw Object.assign(Error("changed"), { response: { status: 409 } });
  };
  for (const request of [
    () => service.updateWorkReport(id, 0, values),
    () => service.createWorkReport(date, values),
    () => service.submitWorkReport(id, 0),
  ]) {
    await assert.rejects(request(), /changed/);
  }
  assert.equal(calls, 3);
  assert.equal(values.completedTasks, "Progress");
});
test("malformed success responses, mismatched IDs and inconsistent versions are rejected", async () => {
  api.defaults.adapter = async () => envelope({ report: draft });
  await assert.rejects(service.getTodayWorkReport());
  await assert.rejects(service.updateWorkReport(id, 0, values));
  await assert.rejects(service.getWorkReportById("invalid"));
  api.defaults.adapter = async () =>
    envelope({ report: draft, availability: {}, today: date });
  await assert.rejects(service.getWorkReportById("b".repeat(24)));
});

test("combined clock-out checks encoded bytes while preserving valid multibyte drafts", () => {
  const full = (unit) =>
    Object.fromEntries(u.keys.map((key) => [key, unit.repeat(2000)]));
  const large = full(String.fromCodePoint(0x754c));
  assert.deepEqual(u.validate(large, true), {});
  assert.equal(clock.clockOutSizeError(u.combinedBody(draft, large)), "");
  assert.equal(clock.clockOutSizeError(u.combinedBody(draft, full("a"))), "");
  assert.equal(clock.clockOutSizeError(u.combinedBody(submitted, large)), "");
  assert.equal(clock.clockOutSizeError(undefined), "");
  assert.equal(large.completedTasks.length, 2000);
});

test("valid encoded content above 16 KiB fits the clock-out contract", () => {
  for (const unit of ["ક", "क", "😀ક", "ક\t"]) {
    const values = Object.fromEntries(
      u.keys.map((key) => [key, unit.repeat(Math.floor(2000 / unit.length))]),
    );
    assert.deepEqual(u.validate(values, true), {});
    for (const row of [null, draft]) {
      const body = u.combinedBody(row, values);
      const raw = JSON.stringify(body);
      const bytes = Buffer.byteLength(raw, "utf8");
      assert.equal(new TextEncoder().encode(raw).byteLength, bytes);
      assert.ok(bytes > 16 * 1024 && bytes <= 64 * 1024);
      assert.equal(clock.clockOutSizeError(body), "");
    }
  }
});

test("clock-out accepts exactly 64 KiB and retains oversized input for editing", () => {
  const values = { ...empty, completedTasks: "क".repeat(2000) };
  const body = u.combinedBody(draft, values);
  const remaining = 64 * 1024 - Buffer.byteLength(JSON.stringify(body));
  body.workReport.completedTasks += "x".repeat(remaining);
  assert.equal(Buffer.byteLength(JSON.stringify(body)), 65536);
  assert.equal(clock.clockOutSizeError(body), "");
  body.workReport.completedTasks += "x";
  const before = JSON.stringify(body);
  assert.equal(Buffer.byteLength(before), 65537);
  assert.match(clock.clockOutSizeError(body), /64 KiB/);
  assert.equal(JSON.stringify(body), before);
  assert.equal(values.completedTasks.length, 2000);
  assert.ok(
    u.validate({ ...values, completedTasks: values.completedTasks + "a" }, true)
      .completedTasks,
  );
});
