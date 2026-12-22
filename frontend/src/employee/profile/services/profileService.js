import apiClient from "@/core/services/apiClient";

export async function getProfile({ signal } = {}) {
  const { data } = await apiClient.get("/employees/me", { signal });
  return data.data;
}

export async function updateProfile(updates) {
  const { data } = await apiClient.patch("/employees/me", updates);
  return data.data;
}
