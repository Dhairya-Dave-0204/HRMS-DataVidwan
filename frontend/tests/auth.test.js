import {
  getOrganizationDate,
  presentHoliday,
} from "../src/employee/holidays/holidayDates.js";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { createServer } from "vite";
import { PERMISSIONS as backend } from "../../backend/src/constants/permissions.js";

const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());

const { PERMISSIONS, hasPermission } = await vite.ssrLoadModule(
  "@/core/authorization/permissions.js",
);
const { AuthContext } = await vite.ssrLoadModule("@/core/auth/useAuth.js");
const { default: ProtectedRoute } = await vite.ssrLoadModule(
  "@/app/routes/ProtectedRoute.jsx",
);
const { default: appRoutes } = await vite.ssrLoadModule(
  "@/app/routes/AppRoutes.jsx",
);

const { default: api, connectAuth } = await vite.ssrLoadModule(
  "@/core/services/apiClient.js",
);

function dashboard(user, isLoading = false, path = "/employee/dashboard") {
  const value = { user, isAuthenticated: Boolean(user), isLoading };
  return renderToStaticMarkup(
    h(
      AuthContext.Provider,
      { value },
      h(
        MemoryRouter,
        { initialEntries: [path] },
        h(Routes, null, h(Route, { element: h(ProtectedRoute) }, appRoutes)),
      ),
    ),
  );
}

test("directory route and sidebar require directory permission", () => {
  const path = "/employee/employees";
  assert.doesNotMatch(dashboard(null, false, path), /Employee Directory/);
  const user = { id: "test", permissions: [PERMISSIONS.DASHBOARD_READ_OWN] };
  const denied = dashboard(user, false, path);
  assert.match(denied, /Access denied/);
  assert.doesNotMatch(denied, /Loading employees|href="\/employee\/employees"/);
  user.permissions.push(PERMISSIONS.DIRECTORY_READ_ALL);
  const html = dashboard(user, false, path);
  assert.match(html, /href="\/employee\/employees"/);
  assert.match(html, /Employee Directory/);
  assert.match(html, /Loading employees/);
  assert.match(html, /Back to Dashboard/);
});

test("directory cards show professional identity only and support multiple roles", async () => {
  const { EmployeeIdentity, EmployeeDialog } = await vite.ssrLoadModule(
    "@/employee/employees/components/employeeComponent.index.js",
  );
  const employee = {
    firstName: "Ana Maria",
    lastName: "Van Roy",
    designation: null,
    roles: ["EMPLOYEE", "HR_ADMIN", "SUPER_ADMIN"],
    email: "ana@example.com",
    bio: "Test biography",
    address: "Private address",
  };
  const card = renderToStaticMarkup(h(EmployeeIdentity, { employee }));
  for (const text of [
    "AV",
    "Ana Maria Van Roy",
    "Not provided",
    "Employee",
    "HR Admin",
    "Super Admin",
  ]) {
    assert.ok(card.includes(text));
  }
  assert.doesNotMatch(card, /ana@example|Test biography|Private address/);
  const dialog = renderToStaticMarkup(
    h(EmployeeDialog, { employee, details: employee }),
  );
  assert.match(dialog, /ana@example.com/);
  assert.match(dialog, /Test biography/);
  assert.doesNotMatch(dialog, /Private address/);
  assert.doesNotThrow(() =>
    renderToStaticMarkup(h(EmployeeIdentity, { employee: { roles: null } })),
  );
});

test("directory ranges use returned count and hide unnecessary controls", async () => {
  const { EmployeePagination } = await vite.ssrLoadModule(
    "@/employee/employees/components/employeeComponent.index.js",
  );
  const render = (page, count, totalPages, totalEmployees) =>
    renderToStaticMarkup(
      h(EmployeePagination, {
        count,
        pagination: { page, limit: 20, totalPages, totalEmployees },
      }),
    );
  assert.equal(render(1, 0, 0, 0), "");
  assert.doesNotMatch(render(1, 2, 1, 2), /Next|Previous/);
  const last = render(3, 17, 3, 57);
  assert.match(last, /Showing 41\u201357 of 57 employees/);
  assert.match(last, /disabled=""[^>]*>Next/);
  assert.match(render(1, 20, 3, 57), /disabled=""[^>]*>Previous/);
});

test("directory service forwards trimmed search, page and cancellation to the shared client", async (t) => {
  const { getEmployees, getEmployeeById } = await vite.ssrLoadModule(
    "@/employee/employees/services/employeeService.js",
  );
  const { signal } = new AbortController();
  const calls = [];
  t.mock.method(api, "get", async (url, config) => {
    calls.push({ url, ...config });
    return { data: { data: "result" } };
  });
  assert.equal(
    await getEmployees({ search: "  Ana V  ", page: 2 }, { signal }),
    "result",
  );
  assert.equal(await getEmployeeById("abc", { signal }), "result");
  assert.deepEqual(calls, [
    {
      url: "/employees/directory",
      params: { search: "Ana V", page: 2, limit: 20 },
      signal,
    },
    { url: "/employees/directory/abc", signal },
  ]);
});

test("leave history and request creation use separate permissions", () => {
  const path = "/employee/leaves";
  const user = { id: "test", permissions: [PERMISSIONS.DASHBOARD_READ_OWN] };
  assert.doesNotMatch(dashboard(null, false, path), /Leave Requests History/);
  assert.match(dashboard(user, false, path), /Access denied/);
  assert.doesNotMatch(dashboard(user), /href="\/employee\/leaves"/);
  user.permissions.push(PERMISSIONS.LEAVE_READ_OWN);
  const html = dashboard(user, false, path);
  assert.match(html, /href="\/employee\/leaves"/);
  assert.match(html, /Leave Requests History/);
  assert.doesNotMatch(html, /Submit Leave Request/);
  user.permissions.push(PERMISSIONS.LEAVE_CREATE_OWN);
  assert.match(dashboard(user, false, path), /Submit Leave Request/);
});

test("leave dates are inclusive and pending requests do not mark attendance", async () => {
  const { leaveDays } = await vite.ssrLoadModule(
    "@/employee/leaves/utils/leaveRequests.js",
  );
  const { buildMonth } = await vite.ssrLoadModule(
    "@/employee/attendance/utils/calendar.js",
  );
  const date = "2026-12-21";
  assert.equal(leaveDays(date, date), 1);
  assert.equal(leaveDays("2026-12-31", "2027-01-02"), 3);
  assert.ok(leaveDays("2026-12-22", date) < 1);
  const request = { fromDate: date, toDate: date, status: "Pending" };
  const status = () =>
    buildMonth(new Date(2026, 11, 1), date, {}, [request]).find(
      (cell) => cell?.iso === date,
    ).status;
  assert.equal(status(), "Pending");
  request.status = "Approved";
  assert.equal(status(), "Leave");
});

test("profile shows authenticated initials and respects read and update permissions", async () => {
  const path = "/employee/profile";
  const user = {
    id: "employee",
    email: "anita@example.com",
    roles: ["EMPLOYEE", "HR_ADMIN"],
    permissions: [PERMISSIONS.DASHBOARD_READ_OWN],
    employee: {
      firstName: "Anita",
      lastName: "Sharma",
      initials: "AS",
      employeeCode: "EMP001",
      designation: "Software Developer",
    },
  };
  assert.doesNotMatch(dashboard(null, false, path), /My Profile/);
  assert.match(dashboard(user, false, path), /Access denied/);
  assert.doesNotMatch(dashboard(user), /href="\/employee\/profile"/);

  user.permissions.push(PERMISSIONS.PROFILE_READ_OWN);
  const loading = dashboard(user, false, path);
  assert.match(loading, /Loading profile/);
  assert.match(loading, /href="\/employee\/profile"/);
  const { ProfileDetails, ProfileSummary } = await vite.ssrLoadModule(
    "@/employee/profile/components/profileComponent.index.js",
  );
  const profile = { ...user.employee, email: user.email, roles: user.roles };
  const details = () =>
    renderToStaticMarkup(
      h(ProfileDetails, {
        details: profile,
        canEdit: hasPermission(user, PERMISSIONS.PROFILE_UPDATE_OWN),
      }),
    );
  const html = renderToStaticMarkup(h(ProfileSummary, { profile })) + details();
  assert.match(html, /Not provided/);
  assert.match(html, />AS<\/span>/);
  assert.match(html, /Anita Sharma/);
  assert.match(html, /EMP001/);
  assert.match(html, /Designation.*Software Developer/s);
  assert.doesNotMatch(html, />Roles</);
  assert.match(html, /HR Admin/);
  assert.match(
    loading,
    /<button[^>]*disabled[^>]*aria-describedby="password-status"[^>]*>.*?Change Password<\/button>/s,
  );
  for (const label of [
    "First Name",
    "Last Name",
    "Contact Name",
    "Relationship",
    "Contact Number",
    "Date of Birth",
    "Phone Number",
    "Emergency Contact",
    "Bio",
    "Current Residential Address",
  ]) {
    assert.ok(html.includes(label));
  }
  assert.doesNotMatch(html, /Edit Profile|<img|type="file"/);
  user.permissions.push(PERMISSIONS.PROFILE_UPDATE_OWN);
  assert.match(details(), /Edit Profile/);
});

test("holiday navigation and direct access require dedicated permission", () => {
  const path = "/employee/holidays";
  const user = {
    id: "test",
    permissions: [
      PERMISSIONS.DASHBOARD_READ_OWN,
      PERMISSIONS.ATTENDANCE_READ_OWN,
    ],
  };
  assert.doesNotMatch(dashboard(null, false, path), /Annual Holiday Calendar/);
  const denied = dashboard(user, false, path);
  assert.match(denied, /Access denied/);
  assert.doesNotMatch(denied, /href="\/employee\/holidays"|Loading holidays/);
  user.permissions.push(PERMISSIONS.HOLIDAY_READ_ALL);
  assert.match(dashboard(user), /href="\/employee\/holidays"/);
  assert.match(dashboard(user, false, "/employee/attendance"), /All 2026/);
  const html = dashboard(user, false, path);
  assert.ok(
    html.includes(
      getOrganizationDate().slice(0, 4) + " Annual Holiday Calendar",
    ),
  );
  assert.match(html, /Loading holidays/);
  assert.doesNotMatch(html, /Total Holidays|No holidays|<tbody/);
});

test("organization year changes at Kolkata midnight", () => {
  assert.equal(
    getOrganizationDate(new Date("2026-12-31T18:29:59.999Z")),
    "2026-12-31",
  );
  assert.equal(
    getOrganizationDate(new Date("2026-12-31T18:30:00Z")),
    "2027-01-01",
  );
});

test("date-only formatting preserves weekday and counts today as upcoming", () => {
  const today = "2024-02-29";
  const row = presentHoliday({ date: today, type: "COMPANY" }, today);
  assert.equal(row.dateLabel, "Feb 29, 2024");
  assert.equal(row.day, "Thursday");
  assert.equal(row.type, "COMPANY");
  assert.equal(row.status, "Upcoming");
  assert.equal(
    presentHoliday({ date: "2023-12-31" }, today).status,
    "Completed",
  );
  assert.equal(
    presentHoliday({ date: "2025-01-01" }, today).status,
    "Upcoming",
  );
});

test("annual summary counts all rows and table safely renders type labels", async () => {
  const { HolidayTable, HolidaySummary } = await vite.ssrLoadModule(
    "@/employee/holidays/components/holidayComponent.index.js",
  );
  const holidays = ["NATIONAL", "FESTIVAL", "COMPANY", "UNKNOWN"].map(
    (type, i) =>
      presentHoliday(
        {
          id: type,
          type,
          date: "2030-01-0" + (i + 1),
          name: type,
          description: i ? null : "<test>",
        },
        "2030-01-02",
      ),
  );
  const render = (component, rows) =>
    renderToStaticMarkup(h(component, { holidays: rows, year: 2030 }));
  const counts = (rows) =>
    [...render(HolidaySummary, rows).matchAll(/>(\d+)<\/p>/g)].map((m) =>
      Number(m[1]),
    );
  assert.deepEqual(counts([]), [0, 0, 0]);
  assert.deepEqual(counts(holidays), [4, 3, 1]);
  assert.match(render(HolidaySummary, holidays), /Total Holidays \(2030\)/);
  const html = render(HolidayTable, holidays);
  assert.match(html, /holidays in 2030/);
  assert.match(
    html,
    /National Holiday.*Festival Holiday.*Company Holiday.*Other/s,
  );
  assert.match(html, /&lt;test&gt;/);
  assert.doesNotMatch(html, />null<|>undefined</);
});

test("holiday service uses shared client and forwards year, signal and failures", async (t) => {
  const { getHolidays } = await vite.ssrLoadModule(
    "@/employee/holidays/services/holidayService.js",
  );
  const { signal } = new AbortController();
  const result = { year: 2030, holidays: [] };
  const get = t.mock.method(api, "get", async () => ({
    data: { data: result },
  }));
  assert.equal(await getHolidays(2030, { signal }), result);
  assert.deepEqual(get.mock.calls[0].arguments, [
    "/holidays",
    { params: { year: 2030 }, signal },
  ]);
  get.mock.mockImplementation(async () => {
    throw new Error("offline");
  });
  await assert.rejects(getHolidays(2030), /offline/);
});

test("daily work report navigation, history and submission require the correct permissions", () => {
  const path = "/employee/daily-work-report";
  const user = {
    id: "employee",
    permissions: [PERMISSIONS.DASHBOARD_READ_OWN],
  };
  assert.doesNotMatch(
    dashboard(null, false, path),
    /Submitted Reports History/,
  );
  assert.match(dashboard(user, false, path), /Access denied/);
  assert.doesNotMatch(dashboard(user), /href="\/employee\/daily-work-report"/);
  user.permissions.push(PERMISSIONS.WORK_REPORT_READ_OWN);
  const history = dashboard(user, false, path);
  assert.match(history, /Submitted Reports History/);
  assert.match(history, /href="\/employee\/daily-work-report"/);
  assert.doesNotMatch(history, /Submit Daily Report|aria-label="Delete /);
  user.permissions.push(PERMISSIONS.WORK_REPORT_CREATE_OWN);
  assert.match(dashboard(user, false, path), /Submit Daily Report/);
});

test("attendance navigation and clock controls respect separate permissions", () => {
  const path = "/employee/attendance";
  const user = { permissions: [PERMISSIONS.DASHBOARD_READ_OWN] };
  assert.doesNotMatch(dashboard(null, false, path), /Monthly Calendar/);
  assert.match(dashboard(user, false, path), /Access denied/);
  assert.doesNotMatch(dashboard(user), /href="\/employee\/attendance"/);
  user.permissions.push(PERMISSIONS.ATTENDANCE_READ_OWN);
  const html = dashboard(user, false, path);
  assert.match(html, /Monthly Calendar/);
  assert.match(html, /href="\/employee\/attendance"/);
  assert.doesNotMatch(html, /lucide-log-in/);
  user.permissions.push(PERMISSIONS.ATTENDANCE_CREATE_OWN);
  assert.match(dashboard(user, false, path), /lucide-log-in/);
});

test("announcements require dashboard access and link back to the dashboard", () => {
  const path = "/employee/announcements";
  const user = { permissions: [PERMISSIONS.DASHBOARD_READ_OWN] };
  assert.match(dashboard(user), /href="\/employee\/announcements"/);
  const html = dashboard(user, false, path);
  assert.match(html, /Search announcements/);
  assert.match(html, /Back to Dashboard/);
  assert.doesNotMatch(dashboard(null, false, path), /Search announcements/);
  const denied = dashboard({ permissions: [] }, false, path);
  assert.match(denied, /Access denied/);
  assert.doesNotMatch(denied, /href="\/employee\/announcements"/);
});

test("frontend permission names match the backend", () => {
  assert.deepEqual(PERMISSIONS, backend);
});

test("only exact effective permissions grant access", () => {
  for (const permissions of [
    null,
    undefined,
    [],
    "dashboard:read:own",
    ["dashboard:read:all"],
  ]) {
    assert.equal(
      hasPermission({ permissions }, PERMISSIONS.DASHBOARD_READ_OWN),
      false,
    );
  }
  assert.equal(hasPermission(null, PERMISSIONS.DASHBOARD_READ_OWN), false);
  assert.equal(
    hasPermission(
      { permissions: [PERMISSIONS.LEAVE_READ_OWN] },
      PERMISSIONS.LEAVE_CREATE_OWN,
    ),
    false,
  );
});

test("guest and loading states never render dashboard content", () => {
  assert.doesNotMatch(dashboard(null), /Employee Overview/);
  assert.match(dashboard(null, true), /Loading workspace/);
});

test("a role name cannot bypass a missing dashboard permission", () => {
  const html = dashboard({ roles: ["SUPER_ADMIN"], permissions: [] });
  assert.match(html, /Access denied/);
  assert.doesNotMatch(html, /Employee Overview/);
});

test("employee and multi-role users can access the same dashboard", () => {
  for (const roles of [["EMPLOYEE"], ["EMPLOYEE", "HR_ADMIN", "SUPER_ADMIN"]]) {
    const html = dashboard({
      roles,
      permissions: [PERMISSIONS.DASHBOARD_READ_OWN],
    });
    assert.match(html, /Employee Overview/);
    assert.match(html, /href="\/employee\/dashboard"/);
    assert.match(html, /Monthly Attendance Summary/);
  }
});

function setupClient(t) {
  const previous = globalThis.window;
  globalThis.window = { location: { href: "http://localhost:5173/" } };
  const state = { token: "initial", renewals: 0, cleared: false };
  const disconnect = connectAuth({
    getSession: () =>
      state.cleared ? null : { user: { id: "test" }, accessToken: state.token },
    renew: async () => {
      state.renewals++;
      state.token = "renewed";
    },
    clear: () => {
      state.cleared = true;
    },
  });
  t.after(() => {
    disconnect();
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  return state;
}

function rejectRequest(config, status, message) {
  return Promise.reject({ config, response: { status, data: { message } } });
}

test("expired bearer request retries once with the new token", async (t) => {
  const state = setupClient(t);
  const headers = [];
  await api.get("/auth/me", {
    adapter(config) {
      headers.push(config.headers.get("Authorization"));
      if (headers.length === 1)
        return rejectRequest(config, 401, "Access token expired.");
      return Promise.resolve({ config, status: 200, data: {} });
    },
  });
  assert.deepEqual(headers, ["Bearer initial", "Bearer renewed"]);
  assert.equal(state.renewals, 1);
});

test("a repeated expiration stops after one retry", async (t) => {
  const state = setupClient(t);
  await assert.rejects(
    api.get("/auth/me", {
      adapter: (config) => rejectRequest(config, 401, "Access token expired."),
    }),
  );
  assert.equal(state.renewals, 1);
  assert.equal(state.cleared, true);
});

test("forbidden requests and login, refresh or logout failures never renew", async (t) => {
  const state = setupClient(t);
  const service = await vite.ssrLoadModule("@/core/auth/authService.js");
  const original = api.defaults.adapter;
  t.after(() => {
    api.defaults.adapter = original;
  });
  const sent = [];
  api.defaults.adapter = (config) => {
    sent.push(config.headers.get("Authorization"));
    return rejectRequest(
      config,
      config.skipAuth ? 401 : 403,
      "Access token expired.",
    );
  };
  await assert.rejects(service.login({}));
  await assert.rejects(service.refresh());
  await assert.rejects(service.logout());
  await assert.rejects(service.getMe());
  assert.deepEqual(sent, [undefined, undefined, undefined, "Bearer initial"]);
  assert.equal(state.renewals, 0);
  assert.equal(state.cleared, false);
});

test("revoked sessions clear authentication without refreshing", async (t) => {
  const state = setupClient(t);
  await assert.rejects(
    api.get("/auth/me", {
      adapter: (config) =>
        rejectRequest(config, 401, "Invalid or expired session."),
    }),
  );
  assert.equal(state.cleared, true);
  assert.equal(state.renewals, 0);
});

test("login and session restoration expose the same employee initials", async (t) => {
  const service = await vite.ssrLoadModule("@/core/auth/authService.js");
  const original = api.defaults.adapter;
  t.after(() => {
    api.defaults.adapter = original;
  });

  const employee = {
    id: "employee",
    employeeCode: "EMP001",
    firstName: "  anita",
    lastName: "sharma",
  };
  const user = { id: "user", roles: ["EMPLOYEE"], permissions: [] };
  api.defaults.adapter = async (config) => ({
    config,
    status: 200,
    data: {
      data:
        config.url === "/auth/login"
          ? {
              user: {
                ...user,
                employee: { ...employee, profileImage: "unused" },
              },
            }
          : { user, employee },
    },
  });

  const login = await service.login({});
  const restored = await service.getMe();
  assert.deepEqual(login.user.employee, {
    ...employee,
    initials: "AS",
    designation: null,
  });
  assert.deepEqual(restored.user, login.user);
});

test("profile patches contain only changed editable fields and complete contacts", async () => {
  const { prepareUpdates } = await vite.ssrLoadModule(
    "@/employee/profile/profileFields.js",
  );
  const profile = {
    firstName: "Ana",
    lastName: "Van Roy",
    dateOfBirth: "2000-02-29",
    phoneNumber: "+12345678901",
    bio: "Hello",
    address: "One\nTwo",
    emergencyContact: {
      name: "Chris",
      relationship: "Friend",
      phoneNumber: "0123456789",
    },
  };
  const draft = new FormData();
  for (const [key, value] of Object.entries(profile)) {
    if (key !== "emergencyContact") draft.set(key, value);
  }
  for (const [key, value] of Object.entries(profile.emergencyContact)) {
    draft.set("emergencyContact." + key, value);
  }
  for (const key of [
    "id",
    "userId",
    "employeeCode",
    "email",
    "roles",
    "designation",
  ]) {
    draft.set(key, "ignored");
  }
  const prepare = () => prepareUpdates(profile, draft);
  assert.deepEqual(prepare(), { updates: {}, errors: {} });
  draft.set("firstName", "  \u00c9va-Marie  ");
  assert.deepEqual(prepare().updates, { firstName: "\u00c9va-Marie" });
  draft.set("firstName", "Ana");
  draft.set("emergencyContact.relationship", "Parent");
  assert.deepEqual(prepare().updates, {
    emergencyContact: { ...profile.emergencyContact, relationship: "Parent" },
  });
  draft.set("emergencyContact.name", "");
  assert.ok(prepare().errors["emergencyContact.name"]);
  for (const key of [
    "emergencyContact.relationship",
    "emergencyContact.phoneNumber",
    "bio",
    "address",
  ]) {
    draft.set(key, " ");
  }
  assert.deepEqual(prepare(), {
    errors: {},
    updates: { bio: null, address: null, emergencyContact: null },
  });
  for (const date of ["", "2023-02-29", "9999-01-01", "0000-01-01"]) {
    draft.set("dateOfBirth", date);
    assert.ok(prepare().errors.dateOfBirth);
  }
  for (const phone of [
    "",
    "123456789",
    "1234567890a",
    "123-4567890",
    "1234567890123456",
  ]) {
    draft.set("phoneNumber", phone);
    assert.ok(prepare().errors.phoneNumber);
  }
  for (const [key, limit] of [
    ["firstName", 100],
    ["lastName", 100],
    ["bio", 500],
    ["address", 500],
    ["emergencyContact.relationship", 50],
  ]) {
    draft.set(key, "a".repeat(limit + 1));
    assert.ok(prepare().errors[key]);
  }
});
