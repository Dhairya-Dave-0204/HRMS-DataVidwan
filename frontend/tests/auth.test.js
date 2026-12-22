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

test("directory navigation and employee cards require dashboard permission", async () => {
  const path = "/employee/employees";
  assert.doesNotMatch(dashboard(null, false, path), /Employee Directory/);
  const denied = dashboard({ permissions: [] }, false, path);
  assert.match(denied, /Access denied/);
  assert.doesNotMatch(denied, /Aarav Sharma|href="\/employee\/employees"/);
  const user = { id: "test", permissions: [PERMISSIONS.DASHBOARD_READ_OWN] };
  const html = dashboard(user, false, path);
  assert.match(html, /href="\/employee\/employees"/);
  assert.match(html, /Employee Directory/);
  const { employees } = await vite.ssrLoadModule("@/employee/employees/data/employees.js");
  assert.equal(html.match(/aria-haspopup="dialog"/g).length, employees.length);
  for (const employee of employees) {
    assert.ok(html.includes(employee.name));
    assert.ok(!html.includes(employee.email));
    assert.ok(html.includes(employee.designation));
    assert.ok(html.includes(employee.role));
    assert.ok(!html.includes(employee.bio));
  }
  assert.match(html, />AS<\/span>/);
  assert.doesNotMatch(html, /<table|Clocked In|Reports Submitted|Notify|DV-EMP-001/);
  assert.match(html, /Back to Dashboard/);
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
  const { leaveDays } = await vite.ssrLoadModule("@/employee/leaves/utils/leaveRequests.js");
  const { buildMonth } = await vite.ssrLoadModule("@/employee/attendance/utils/calendar.js");
  const date = "2026-12-21";
  assert.equal(leaveDays(date, date), 1);
  assert.equal(leaveDays("2026-12-31", "2027-01-02"), 3);
  assert.ok(leaveDays("2026-12-22", date) < 1);
  const request = { fromDate: date, toDate: date, status: "Pending" };
  const status = () => buildMonth(new Date(2026, 11, 1), date, {}, [request])
    .find((cell) => cell?.iso === date).status;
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
    employee: { firstName: "Anita", lastName: "Sharma", initials: "AS", employeeCode: "EMP001", designation: "Software Developer" },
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
  const details = () => renderToStaticMarkup(h(ProfileDetails, {
    details: profile, canEdit: hasPermission(user, PERMISSIONS.PROFILE_UPDATE_OWN),
  }));
  const html = renderToStaticMarkup(h(ProfileSummary, { profile })) + details();
  assert.match(html, /Not provided/);
  assert.match(html, />AS<\/span>/);
  assert.match(html, /Anita Sharma/);
  assert.match(html, /EMP001/);
  assert.match(html, /Designation.*Software Developer/s);
  assert.doesNotMatch(html, />Roles</);
  assert.match(html, /HR Admin/);
  assert.match(loading, /<button[^>]*disabled[^>]*aria-describedby="password-status"[^>]*>.*?Change Password<\/button>/s);
  for (const label of ["First Name", "Last Name", "Contact Name", "Relationship", "Contact Number", "Date of Birth", "Phone Number", "Emergency Contact", "Bio", "Current Residential Address"]) {
    assert.ok(html.includes(label));
  }
  assert.doesNotMatch(html, /Edit Profile|<img|type="file"/);
  user.permissions.push(PERMISSIONS.PROFILE_UPDATE_OWN);
  assert.match(details(), /Edit Profile/);
});

test("holiday navigation and annual calendar require dashboard access", () => {
  const path = "/employee/holidays";
  const user = { permissions: [PERMISSIONS.DASHBOARD_READ_OWN, PERMISSIONS.ATTENDANCE_READ_OWN] };
  assert.doesNotMatch(dashboard(null, false, path), /Annual Holiday Calendar/);
  assert.match(dashboard({ permissions: [] }, false, path), /Access denied/);
  assert.match(dashboard(user), /href="\/employee\/holidays"/);
  assert.match(dashboard(user, false, "/employee/attendance"), /All 2026/);
  const html = dashboard(user, false, path);
  assert.match(html, /2026 Annual Holiday Calendar/);
  assert.equal(html.match(/<tbody.*?<\/tbody>/s)[0].match(/<tr /g).length, 16);
  assert.doesNotMatch(html, /Jan 01, 2027/);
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
  assert.deepEqual(login.user.employee, { ...employee, initials: "AS", designation: null });
  assert.deepEqual(restored.user, login.user);
});

test("profile patches contain only changed editable fields and complete contacts", async () => {
  const { prepareUpdates } = await vite.ssrLoadModule("@/employee/profile/profileFields.js");
  const profile = {
    firstName: "Ana", lastName: "Van Roy", dateOfBirth: "2000-02-29",
    phoneNumber: "+12345678901", bio: "Hello", address: "One\nTwo",
    emergencyContact: { name: "Chris", relationship: "Friend", phoneNumber: "0123456789" },
  };
  const draft = new FormData();
  for (const [key, value] of Object.entries(profile)) {
    if (key !== "emergencyContact") draft.set(key, value);
  }
  for (const [key, value] of Object.entries(profile.emergencyContact)) {
    draft.set("emergencyContact." + key, value);
  }
  for (const key of ["id", "userId", "employeeCode", "email", "roles", "designation"]) {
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
  for (const key of ["emergencyContact.relationship", "emergencyContact.phoneNumber", "bio", "address"]) {
    draft.set(key, " ");
  }
  assert.deepEqual(prepare(), { errors: {}, updates: { bio: null, address: null, emergencyContact: null } });
  for (const date of ["", "2023-02-29", "9999-01-01", "0000-01-01"]) {
    draft.set("dateOfBirth", date);
    assert.ok(prepare().errors.dateOfBirth);
  }
  for (const phone of ["", "123456789", "1234567890a", "123-4567890", "1234567890123456"]) {
    draft.set("phoneNumber", phone);
    assert.ok(prepare().errors.phoneNumber);
  }
  for (const [key, limit] of [["firstName", 100], ["lastName", 100], ["bio", 500], ["address", 500], ["emergencyContact.relationship", 50]]) {
    draft.set(key, "a".repeat(limit + 1));
    assert.ok(prepare().errors[key]);
  }
});
