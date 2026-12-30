import { useEffect, useMemo, useState } from "react";
import { leaveError } from "@/employee/leaves/utils/leaveRequests";
import { getOrganizationDate } from "@/employee/holidays/holidayDates";

// Each result belongs to one account, selection and refresh generation.
export function useLeaveData(load, input, scope) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState(null);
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
        const data = await load(input, { signal });
        if (!signal.aborted) setState({ key, data });
      } catch (error) {
        if (!signal.aborted) setState({ key, error: leaveError(error) });
      }
    });
    return () => controller.abort();
  }, [key, load, input, scope]);
  return {
    ...(scope && state?.key === key ? state : { loading: Boolean(scope) }),
    retry: () => setRevision((n) => n + 1),
  };
}

export function useOrganizationDay() {
  const [clock, setClock] = useState(null);
  const [today, setToday] = useState(getOrganizationDate);
  useEffect(() => {
    let timer;
    function sync() {
      clearTimeout(timer);
      const now = clock
        ? clock.time + performance.now() - clock.received
        : Date.now();
      const date = getOrganizationDate(new Date(now));
      setToday(date);
      timer = setTimeout(sync, Date.parse(date + "T18:30:00Z") - now + 50);
    }
    let active = true;
    queueMicrotask(() => {
      if (active) sync();
    });
    window.addEventListener("focus", sync);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("focus", sync);
    };
  }, [clock]);
  return [
    today,
    (serverTime) =>
      setClock({ time: Date.parse(serverTime), received: performance.now() }),
  ];
}
