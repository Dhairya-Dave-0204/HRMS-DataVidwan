import apiClient from "@/core/services/apiClient";

export async function getHolidays(year, { signal } = {}) {
  const { data } = await apiClient.get("/holidays", { params: { year }, signal });
  return data.data;
}
