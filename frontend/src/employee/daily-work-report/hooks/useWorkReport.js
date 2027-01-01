import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getTodayWorkReport,
  lookupReport,
} from "../services/workReportService";
import { problem } from "../utils/reports";

export function useReportRead(fetchData, input, scope) {
  const [state, set] = useState();
  const [revision, refresh] = useState(0);
  const key = useMemo(
    () => ({ scope, input, revision }),
    [scope, input, revision],
  );
  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    const { signal } = controller;
    queueMicrotask(async () => {
      if (signal.aborted) return;
      try {
        const data = await fetchData(input ?? { signal }, { signal });
        if (!signal.aborted) set({ key, data });
      } catch (error) {
        if (!signal.aborted) set({ key, error: problem(error) });
      }
    });
    return () => controller.abort();
  }, [key, input, scope, fetchData]);
  const retry = useCallback(() => refresh((i) => i + 1), []);
  return {
    ...(scope && state?.key === key ? state : { loading: Boolean(scope) }),
    retry,
  };
}

export function useTodayWorkReport(scope) {
  const { retry, ...result } = useReportRead(
    getTodayWorkReport,
    undefined,
    scope,
  );
  const time = result.data?.serverTime;
  const day = result.data?.date;
  useEffect(() => {
    if (!scope) return;
    let debounce;
    function sync() {
      clearTimeout(debounce);
      if (!document.hidden) debounce = setTimeout(retry, 160);
    }
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    const timer =
      time &&
      setTimeout(
        retry,
        Math.max(0, Date.parse(day + "T18:30:00Z") - Date.parse(time)) + 60,
      );
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
      clearTimeout(timer);
      clearTimeout(debounce);
    };
  }, [scope, time, day, retry]);
  return { ...result, retry };
}

export async function loadEditor(date, { signal }) {
  const today = await getTodayWorkReport({ signal });
  if (!date || date === today.date)
    return { today, row: today.report, permissions: today, date: today.date };
  const { report, availability } = await lookupReport(date, { signal });
  return { today, row: report, permissions: availability, date };
}

export function useUnsaved(dirty) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
