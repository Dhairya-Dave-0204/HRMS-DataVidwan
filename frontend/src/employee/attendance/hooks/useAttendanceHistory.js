import { useCallback, useEffect, useState } from "react";
import { getAttendanceHistory } from "@/employee/attendance/services/attendanceService";

import {
  readError,
  validateHistory,
} from "@/employee/attendance/utils/calendar";

export function useAttendanceHistory() {
  // The first request lets the server resolve the organization month.
  const [view, setView] = useState({
    month: null,
    selected: null,
    data: null,
    error: "",
    loading: true,
    revision: 0,
  });
  const { month, revision } = view;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const [year, number] = month?.split("-").map(Number) ?? [];
    async function load() {
      if (signal.aborted) return;
      try {
        const result = await getAttendanceHistory(
          { year, month: number },
          { signal },
        );
        if (signal.aborted) return;
        const data = validateHistory(result, month);
        setView((current) =>
          current.revision !== revision
            ? current
            : {
                ...current,
                data,
                loading: false,
                selected: current.selected ?? data.today,
              },
        );
      } catch (error) {
        if (signal.aborted) return;
        setView((current) =>
          current.revision !== revision
            ? current
            : {
                ...current,
                data: null,
                loading: false,
                error: readError(error, "monthly history"),
              },
        );
      }
    }
    queueMicrotask(load);
    return () => controller.abort();
  }, [month, revision]);

  function select(date) {
    const next = date.slice(0, 7);
    setView((current) => {
      const visible = current.month ?? current.selected?.slice(0, 7);
      if (next === visible) return { ...current, selected: date };
      return {
        month: next,
        selected: date,
        revision: current.revision + 1,
        data: null,
        error: "",
        loading: true,
      };
    });
  }

  const refresh = useCallback((affectedDate) => {
    setView((current) => {
      const visible = current.month ?? current.selected?.slice(0, 7);
      if (affectedDate && visible && !affectedDate.startsWith(visible))
        return current;
      return {
        ...current,
        month: visible ?? null,
        loading: true,
        error: "",
        revision: current.revision + 1,
      };
    });
  }, []);

  return { ...view, select, refresh };
}
