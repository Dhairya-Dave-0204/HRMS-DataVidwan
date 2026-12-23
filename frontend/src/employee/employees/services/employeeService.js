import apiClient from "@/core/services/apiClient";

export async function getEmployees(
  { search = "", page = 1, limit = 20 } = {},
  { signal } = {},
) {
  const { data } = await apiClient.get("/employees/directory", {
    params: { search: search.trim(), page, limit },
    signal,
  });
  return data.data;
}

export async function getEmployeeById(id, { signal } = {}) {
  const { data } = await apiClient.get(
    "/employees/directory/" + encodeURIComponent(id),
    { signal },
  );
  return data.data;
}
