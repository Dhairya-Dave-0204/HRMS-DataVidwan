import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";

const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const load = (file) => vite.ssrLoadModule("@/employee/attendance/" + file);
const { default: api } = await vite.ssrLoadModule(
  "@/core/services/apiClient.js",
);
const service = await load("services/attendanceService.js");
const {
  adjacentMonth,
  duration,
  clockTime,
  elapsed,
  millisecondsToMidnight,
  buildMonth,
  todaySnapshot,
  validateHistory,
} = await load("utils/calendar.js");
const { getOrganizationDate } = await vite.ssrLoadModule(
  "@/employee/holidays/holidayDates.js",
);
const { ClockControls, AttendanceCalendar, AttendanceSummary, DayDetails } =
  await load("components/attendanceComponent.index.js");

for (const [name, path, method] of [
  ["getTodayAttendance", "today", "get"],
  ["getAttendanceHistory", "history", "get"],
  ["clockIn", "clock-in", "post"],
  ["clockOut", "clock-out", "post"],
]) {
  test(
    "service " + path + " uses shared client and allowed parameters only",
    async () => {
      const { signal } = new AbortController();
      const options = { year: 2028, month: 2, employeeId: "ignored", signal };
      api.defaults.adapter = async (request) => {
        assert.equal(request.method, method);
        assert.equal(request.url, "/attendance/" + path);
        assert.equal(request.data, undefined);
        assert.equal(request.headers.get("Authorization"), undefined);
        if (method === "get") assert.equal(request.signal, signal);
        assert.deepEqual(
          request.params,
          path === "history" ? { year: 2028, month: 2 } : undefined,
        );
        return { data: { data: "result" } };
      };
      assert.equal(await service[name](options, { signal }), "result");
      api.defaults.adapter = async () => {
        throw new Error("offline");
      };
      await assert.rejects(service[name](), /offline/);
    },
  );
}

test("Kolkata clock and midnight are independent of browser timezone", () => {
  assert.equal(
    getOrganizationDate(new Date("2026-12-31T18:29:59.999Z")),
    "2026-12-31",
  );
  assert.equal(
    getOrganizationDate(new Date("2026-12-31T18:30:00Z")),
    "2027-01-01",
  );
  assert.match(clockTime("2026-12-23T04:30:00Z"), /10:00/);
});

test("month navigation handles year rollover and limits", () => {
  assert.equal(adjacentMonth("2026-12-31", 1), "2027-01-01");
  assert.equal(adjacentMonth("2027-01-01", -1), "2026-12-01");
  assert.equal(adjacentMonth("1000-01-01", -1), null);
  assert.equal(adjacentMonth("9999-12-01", 1), null);
});

test("duration retains zero, seconds and totals beyond one day", () => {
  assert.notEqual(duration(null), duration(0));
  assert.deepEqual([0, 10800, 25200, 26124, 180000].map(duration), [
    "00:00:00",
    "03:00:00",
    "07:00:00",
    "07:15:24",
    "50:00:00",
  ]);
});

const today = {
  leave: null,
  date: "2026-12-23",
  timezone: "Asia/Kolkata",
  dayType: "WORKING_DAY",
  serverTime: "2026-12-23T05:00:00Z",
  status: "NOT_CLOCKED_IN",
  canClockIn: true,
  canClockOut: false,
  isEligible: true,
  attendance: null,
};
const active = {
  ...today,
  status: "CLOCKED_IN",
  canClockIn: false,
  canClockOut: true,
  attendance: {
    id: "a",
    clockInAt: "2026-12-23T04:59:00Z",
    clockOutAt: null,
    isLate: true,
    classification: null,
    workingDurationSeconds: null,
  },
};
const controls = (data, options) =>
  render(
    h(ClockControls, {
      clock: { data, canCreate: true, ...options },
    }),
  );

test("restored active timer advances from server reference without drift", () => {
  const snapshot = todaySnapshot(active);
  assert.equal(elapsed(snapshot, snapshot.receivedAt + 3200), 63);
  assert.equal(elapsed(snapshot, snapshot.receivedAt - 70000), 0);
  const html = controls(snapshot, { canCreate: false });
  assert.match(html, /Clocked In/);
  assert.match(html, /Late arrival/);
  assert.doesNotMatch(html, /<button/);
});

test("unavailable, pending and loading controls cannot submit", () => {
  for (const html of [
    controls(null, { loading: true }),
    controls(today, { pending: "in" }),
    controls(null, { error: "Unavailable" }),
    controls(active, { pending: "out" }),
  ])
    assert.equal(html.match(/disabled=""/g)?.length, 2);
  assert.equal(controls(today).match(/disabled=""/g)?.length, 1);
  assert.throws(() => todaySnapshot({ ...active, attendance: null }));
});

for (const [reason, label] of [
  ["HOLIDAY", "Holiday"],
  ["WEEKLY_OFF", "Weekly Off"],
  ["ELIGIBILITY_NOT_STARTED", "eligibility"],
  ["ATTENDANCE_NOT_CONFIGURED", "configured"],
]) {
  test("today explains " + reason, () => {
    const html = controls({
      ...today,
      canClockIn: false,
      unavailableReason: reason,
    });
    assert.ok(html.includes(label));
    assert.equal(html.match(/disabled=""/g).length, 2);
  });
}

test("completed zero duration and stored classification are preserved", () => {
  const completed = todaySnapshot({
    ...active,
    status: "COMPLETED",
    canClockOut: false,
    attendance: {
      ...active.attendance,
      clockOutAt: active.attendance.clockInAt,
      classification: "INSUFFICIENT_HOURS",
      workingDurationSeconds: 0,
    },
  });
  const html = controls(completed);
  assert.match(html, /00:00:00/);
  assert.match(html, /Insufficient Hours/);
  assert.equal(html.match(/disabled=""/g).length, 2);
});

const statistics = {
  onLeaveDays: 0, approvedLeaveDays: 0, paidLeaveDays: 0, unpaidLeaveDays: 0, uncoveredAbsenceDays: 0,
  totalDays: 29,
  workingDays: 0,
  presentDays: 0,
  halfDays: 0,
  absentDays: 0,
  insufficientHoursDays: 0,
  incompleteDays: 0,
  activeDays: 0,
  lateArrivals: 0,
  holidays: 0,
  weeklyOffs: 0,
  pendingWorkingDays: 0,
  notEligibleDays: 29,
  totalWorkingDurationSeconds: 0,
};
const history = {
  year: 2028,
  month: 2,
  today: today.date,
  serverTime: today.serverTime,
  statistics,
  calendar: Array.from({ length: 29 }, (_, i) => ({
    date: "2028-02-" + String(i + 1).padStart(2, "0"),
    leave: null, classification: "NOT_ELIGIBLE",
    isEligible: false,
    attendance: null,
    holiday: null,
    dayType: "WORKING_DAY",
  })),
};

test("empty leap month renders every day and rejects mismatched or incomplete results", () => {
  assert.equal(validateHistory(history, "2028-02"), history);
  const cells = buildMonth(history.calendar);
  assert.equal(cells[2].date, "2028-02-01");
  assert.equal(cells.at(-1).date, "2028-02-29");
  assert.throws(() => validateHistory(history, "2028-03"));
  assert.throws(() => validateHistory({ ...history, calendar: [] }, "2028-02"));
  const missingRecord = structuredClone(history);
  missingRecord.calendar[0].classification = "PRESENT";
  assert.throws(() => validateHistory(missingRecord, "2028-02"));
  assert.throws(() =>
    validateHistory({ ...history, statistics: {} }, "2028-02"),
  );
});

test("calendar cells display all ten server statuses without reclassification", () => {
  const labels = [
    "Present",
    "Half Day",
    "Insufficient Hours",
    "Absent",
    "Clocked In",
    "Incomplete",
    "Holiday",
    "Weekly Off",
    "Pending",
    "Not Eligible",
  ];
  const entries = labels.map((label, i) => ({
    ...history.calendar[i],
    classification: label.toUpperCase().replaceAll(" ", "_"),
  }));
  const html = render(
    h(AttendanceCalendar, {
      calendarDays: buildMonth(entries),
      selectedIso: entries[0].date,
      tasksByDate: {},
    }),
  );
  labels.forEach((label, i) =>
    assert.ok(html.includes(entries[i].date + " - " + label)),
  );
});

test("holiday metadata, stored classification and late flag coexist", () => {
  const day = {
    ...history.calendar[0],
    dayType: "HOLIDAY",
    classification: "HALF_DAY",
    holiday: { name: "Festival day", type: "FESTIVAL" },
    attendance: { ...active.attendance, workingDurationSeconds: 25200 },
  };
  const html = render(h(DayDetails, { day, selected: day.date }));
  for (const label of [
    "Festival day",
    "FESTIVAL",
    "Half Day",
    "Late arrival",
    "07:00:00",
  ])
    assert.ok(html.includes(label));
});

test("monthly summary displays finalized API totals without weighting", () => {
  const html = render(
    h(AttendanceSummary, {
      stats: {
        ...statistics,
        presentDays: 13,
        totalWorkingDurationSeconds: 180000,
      },
    }),
  );
  assert.match(html, />13</);
  assert.match(html, /50:00:00/);
  assert.doesNotMatch(html, /Attendance Rate/);
});

test("a delayed rollover timer cannot extend the server day past Kolkata midnight", () => {
  const snapshot = {
    date: "2026-12-31",
    serverTime: "2026-12-31T18:29:59.800Z",
    receivedAt: 1000,
  };
  assert.equal(millisecondsToMidnight(snapshot, 1199), 1);
  assert.equal(millisecondsToMidnight(snapshot, 1200), 0);
  assert.equal(millisecondsToMidnight(snapshot, 1500), -300);
});

const segment = (durationType, isPaid = true) => ({
  durationType, isPaid, leaveType: isPaid ? "CASUAL" : "UNPAID",
  days: durationType === "FULL_DAY" ? 1 : 0.5,
});
const half = { coverage: "HALF_DAY", approvedDays: 0.5, paidDays: 0.5, unpaidDays: 0,
  segments: [segment("FIRST_HALF")] };
const full = { coverage: "FULL_DAY", approvedDays: 1, paidDays: 1, unpaidDays: 0,
  segments: [segment("FULL_DAY")] };
const mixed = { ...full, paidDays: 0.5, unpaidDays: 0.5,
  segments: [segment("FIRST_HALF"), segment("SECOND_HALF", false)] };

test("full-day block and combined halves preserve lifecycle and privacy", () => {
  for (const leave of [full, mixed]) {
    const data = todaySnapshot({ ...today, canClockIn: false,
      leave: { ...leave, reason: "private", reviewedBy: "private" }, unavailableReason: "APPROVED_FULL_DAY_LEAVE" });
    assert.equal(data.status, "NOT_CLOCKED_IN");
    const html = controls(data);
    assert.match(html, /Clock-in is unavailable during approved full-day leave/);
    assert.doesNotMatch(html, /private/);
    assert.equal(html.match(/disabled=""/g).length, 2);
    if (leave === mixed) assert.match(html, /Second Half/);
  }
});

for (const slot of ["FIRST_HALF", "SECOND_HALF"]) {
  test(slot + " preserves backend clock actions and actual attendance", () => {
    const leave = { ...half, segments: [segment(slot)] };
    assert.equal(todaySnapshot({ ...today, leave }).canClockIn, true);
    assert.equal(todaySnapshot({ ...active, leave }).canClockOut, true);
    const completed = todaySnapshot({ ...active, leave, canClockOut: false, status: "COMPLETED",
      attendance: { ...active.attendance, classification: "PRESENT", clockOutAt: "2026-12-23T12:00:00Z",
        workingDurationSeconds: 25260 } });
    assert.match(controls(completed), /Present/);
    assert.match(controls(completed), /Approved leave/);
  });
}

test("invalid slot combinations and fabricated lifecycle status fail validation", () => {
  for (const leave of [{}, { ...mixed, segments: [segment("FIRST_HALF"), segment("FIRST_HALF")] },
    { ...half, approvedDays: 1 }, { ...half, paidDays: 0 }]) {
    assert.throws(() => todaySnapshot({ ...today, leave }));
  }
  assert.throws(() => todaySnapshot({ ...today, status: "ON_LEAVE", leave: full }));
  assert.throws(() => todaySnapshot({ ...today, leave: full }));
});

test("ON_LEAVE history, mixed entitlement and all five statistics", () => {
  const data = structuredClone(history);
  Object.assign(data.calendar[0], { classification: "ON_LEAVE", isEligible: true, leave: mixed });
  Object.assign(data.statistics, { onLeaveDays: 1, approvedLeaveDays: 1, paidLeaveDays: 0.5,
    unpaidLeaveDays: 0.5, uncoveredAbsenceDays: 0, notEligibleDays: 28, workingDays: 1 });
  assert.equal(validateHistory(data, "2028-02"), data);
  assert.match(render(h(DayDetails, { day: data.calendar[0] })), /On Leave/);
  const html = render(h(AttendanceSummary, { stats: data.statistics }));
  for (const metric of ["On Leave Dates","Approved Leave Days","Paid Leave Days","Unpaid Leave Days","Uncovered Absence Days","0.5"])
    assert.ok(html.includes(metric));
  for (const patch of [{ approvedLeaveDays: 0.5 }, { onLeaveDays: 0 }, { uncoveredAbsenceDays: null },
    { unpaidLeaveDays: 0.25 }, { paidLeaveDays: undefined }]) {
    assert.throws(() => validateHistory({ ...data, statistics: { ...data.statistics, ...patch } }, "2028-02"));
  }
  data.calendar[0].leave = half;
  assert.throws(() => validateHistory(data, "2028-02"));
});

for (const [classification, text] of [["ABSENT","Absent"], ["PENDING","Pending"], ["HOLIDAY","Holiday"],
  ["WEEKLY_OFF","Weekly Off"], ["NOT_ELIGIBLE","Not Eligible"]]) {
  test(classification + " and partial leave render independently", () => {
    const day = { ...history.calendar[0], classification, leave: half };
    const html = render(h(DayDetails, { day }));
    assert.ok(html.includes(text));
    assert.match(html, /First Half/);
  });
}
