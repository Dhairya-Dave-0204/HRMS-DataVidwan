import apiClient from "@/core/services/apiClient";

// Login nests the employee in user, while /me returns it alongside user.
function normalizeUser({ user, employee = user?.employee }) {
  if (!employee || !user) return user;
  const { id, employeeCode, firstName, lastName } = employee;
  const initials = [firstName, lastName]
    .map((name) => Array.from(name?.trim() ?? "")[0])
    .join("")
    .toUpperCase();

  return { ...user, employee: { id, employeeCode, firstName, lastName, initials, designation: employee.designation ?? null } };
}

// Each method returns the nested data from the API response envelope.
export async function login(credentials) {
  const { data } = await apiClient.post("/auth/login", credentials, { skipAuth: true });
  return { ...data.data, user: normalizeUser(data.data) };
}

export async function getMe(accessToken) {
  // Validate a newly issued token before publishing it or retrying any requests.
  const config = accessToken
    ? { skipAuth: true, headers: { Authorization: "Bearer " + accessToken } }
    : {};
  const { data } = await apiClient.get("/auth/me", config);
  return { user: normalizeUser(data.data) };
}

export async function refresh() {
  const { data } = await apiClient.post("/auth/refresh", null, { skipAuth: true });
  return data.data;
}

export async function logout() {
  const { data } = await apiClient.post("/auth/logout", null, { skipAuth: true });
  return data.data;
}
