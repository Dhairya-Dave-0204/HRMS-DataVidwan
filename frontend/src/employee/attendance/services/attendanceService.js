import apiClient from "@/core/services/apiClient";

export async function getTodayAttendance({ signal } = {}) {
  const { data } = await apiClient.get("/attendance/today", { signal });
  return data.data;
}

export async function getAttendanceHistory(
  { year, month } = {},
  { signal } = {},
) {
  const { data } = await apiClient.get("/attendance/history", {
    params: { year, month },
    signal,
  });
  return data.data;
}

export async function clockIn() {
  const { data } = await apiClient.post("/attendance/clock-in");
  return data.data;
}

export async function clockOut(input) {
  const { data } =
    input && Object.hasOwn(input, "workReport")
      ? await apiClient.post("/attendance/clock-out", input)
      : await apiClient.post("/attendance/clock-out");
  return data.data;
}
