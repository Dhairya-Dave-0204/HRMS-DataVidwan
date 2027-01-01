import { problem } from "../../daily-work-report/utils/reports";
import { useReportClockOut } from "./useReportClockOut";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

import {
  clockIn,
  getTodayAttendance,
} from "@/employee/attendance/services/attendanceService";

import {
  millisecondsToMidnight,
  readError,
  todaySnapshot,
} from "@/employee/attendance/utils/calendar";

export function useTodayAttendance(canCreate, refreshHistory, user) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const read = useRef(null);
  const action = useRef(null);
  const latest = useRef(null);

  const accept = useCallback(
    (result, changed = false) => {
      const next = todaySnapshot(result);
      const previous = latest.current;
      latest.current = next;
      setData(next);
      setLoading(false);
      setError("");
      if (previous && previous.date !== next.date) {
        refreshHistory();
      } else if (
        changed ||
        (previous &&
          (previous.status !== next.status ||
            JSON.stringify(previous.leave) !== JSON.stringify(next.leave)))
      ) {
        refreshHistory(next.date);
      }
      return next;
    },
    [refreshHistory],
  );

  const load = useCallback(
    async (reconcile = false) => {
      if (read.current || (action.current && !reconcile)) return;
      const controller = new AbortController();
      read.current = controller;
      setLoading(true);
      setError("");
      try {
        const result = await getTodayAttendance({ signal: controller.signal });
        if (!controller.signal.aborted) return accept(result, reconcile);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (!latest.current || millisecondsToMidnight(latest.current) <= 0)
          setData(null);
        setError(
          reconcile
            ? "Could not confirm the action. Retry to check attendance."
            : readError(failure, "today's attendance"),
        );
      } finally {
        if (read.current === controller) {
          read.current = null;
          setLoading(false);
        }
      }
    },
    [accept],
  );

  useEffect(() => {
    let active = true;
    let debounce;
    // Skip the discarded StrictMode mount.
    queueMicrotask(() => {
      if (active) load();
    });
    function sync() {
      clearTimeout(debounce);
      if (!document.hidden) debounce = setTimeout(() => load(), 150);
    }
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      active = false;
      clearTimeout(debounce);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
      read.current?.abort();
      read.current = null;
      action.current = null;
    };
  }, [load]);

  useEffect(() => {
    if (!data) return;
    const untilMidnight = millisecondsToMidnight(data);
    const timer = setTimeout(
      () => {
        setData(null);
        load();
      },
      Math.max(0, untilMidnight) + 50,
    );
    return () => clearTimeout(timer);
  }, [data, load]);

  const reporting = useReportClockOut(user, {
    action,
    read,
    accept,
    setPending,
    refreshHistory,
    load,
  });

  async function submit(kind) {
    const entering = kind === "in";
    if (
      !canCreate ||
      action.current ||
      read.current ||
      loading ||
      !data ||
      latest.current !== data ||
      reporting.form ||
      !(entering ? data.canClockIn : data.canClockOut)
    )
      return;
    // A queued click can run before a throttled midnight timer.
    if (millisecondsToMidnight(data) <= 0) {
      setData(null);
      await load();
      return;
    }
    if (!entering) return reporting.open(data);
    const token = Symbol();
    action.current = token;
    setPending(kind);
    try {
      const result = await clockIn();
      if (action.current !== token) return;
      accept(result, true);
      toast.success("Clocked in.");
    } catch (failure) {
      if (action.current !== token) return;
      const result = await load(true);
      if (!result || action.current !== token) return;
      const { status, data: body } = failure.response ?? {};
      if (body?.errors?.[0]?.code?.startsWith("DWR_"))
        toast.error(problem(failure));
      else if (status === 409)
        toast.error("Attendance changed. Check your status.");
      else if (status === 403)
        toast.error("You do not have permission to record attendance.");
      else if (result.date === data.date && result.status === "CLOCKED_IN") {
        toast.success("Clock-in confirmed.");
      } else {
        toast("Action not confirmed. Your latest attendance is shown.");
      }
    } finally {
      if (action.current === token) {
        action.current = null;
        setPending(null);
      }
    }
  }

  return {
    data,
    error,
    loading,
    pending,
    submit,
    reporting,
    retry: () => load(),
    canCreate,
  };
}
