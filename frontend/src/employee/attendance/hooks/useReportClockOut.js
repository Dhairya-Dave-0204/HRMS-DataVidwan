import { useLayoutEffect, useState, useRef } from "react";
import toast from "react-hot-toast";
import { clockOut, getTodayAttendance } from "../services/attendanceService";
import { todaySnapshot, millisecondsToMidnight } from "../utils/calendar";
import { getTodayWorkReport } from "../../daily-work-report/services/workReportService";
import {
  assertActive,
  requirement,
  verifyEvidence,
  buildClockOut,
  clockOutSizeError,
  completion,
  reconciled,
  sameSession,
} from "../utils/reportClock";
import {
  fields,
  sameContent,
  problem,
  sameVersion,
  validate,
} from "../../daily-work-report/utils/reports";

function notice(operation) {
  if (operation === "ALREADY_SUBMITTED")
    return "Attendance completed. Your submitted report was retained.";
  return operation === "NOT_REQUIRED"
    ? "Clocked out."
    : "Report submitted and Attendance completed.";
}

export function useReportClockOut(
  user,
  { action: actionRef, read, accept, setPending, refreshHistory, load },
) {
  const [form, set] = useState(null);
  const controller = useRef(null);
  useLayoutEffect(
    () => () => {
      controller.current?.abort();
      actionRef.current = null;
    },
    [actionRef],
  );
  function cancel() {
    if (form?.busy) return;
    if (
      form?.dirty &&
      !window.confirm(
        "Discard your unsaved work report and close this dialog? Attendance will stay active.",
      )
    )
      return;
    controller.current?.abort();
    set(null);
  }
  async function run(original, mode = "open") {
    if (actionRef.current || read.current || !original) return;
    const sending = mode === "send";
    const opening = mode === "open";
    if (sending && (!form?.loaded || form?.blocked || form.busy)) return;
    if (sending && form.row?.status !== "SUBMITTED") {
      const errors = validate(form.values, true);
      if (Object.keys(errors).length) {
        set({ ...form, errors });
        return;
      }
    }
    const token = Symbol();
    actionRef.current = token;
    const request = new AbortController();
    controller.current = request;
    const { signal } = request;
    const alive = () => actionRef.current === token && !signal.aborted;
    const check = () => {
      if (!alive()) throw Error("Cancelled");
    };
    const initial = opening ? { original } : form;
    setPending("out");
    if (!opening)
      set({
        ...initial,
        busy: true,
        message: "Checking current Attendance and report…",
      });
    let sent = false;
    let required = false;
    async function attendance() {
      const next = todaySnapshot(await getTodayAttendance({ signal }));
      check();
      return next;
    }
    async function report() {
      const d = await getTodayWorkReport({ signal });
      check();
      return d;
    }
    function close(result, message) {
      if (!alive()) return;
      accept(result, true);
      set(null);
      toast.success(message);
    }
    function show(next) {
      if (alive()) set({ ...initial, busy: false, blocked: true, ...next });
    }
    try {
      required = requirement(original);
      if (required && opening)
        show({ busy: true, message: "Checking today’s report…" });
      const fresh = await attendance();
      accept(fresh);
      if (fresh.status === "COMPLETED" && sameSession(original, fresh)) {
        const d = required ? await report() : null;
        if (!reconciled(original, fresh, d))
          throw Error(
            "Attendance is complete. Refresh both records to verify the submission.",
          );
        close(fresh, "Attendance completion confirmed.");
        return;
      }
      assertActive(original, fresh);
      const d = required ? await report() : null;
      if (millisecondsToMidnight(fresh) <= 0)
        throw Error("The organization date changed. Refresh Attendance.");
      if (required) {
        const row = verifyEvidence(fresh, d, user);
        if (!sending || !sameVersion(initial.row, row)) {
          if (initial.loaded && !sameVersion(initial.row, row)) {
            show({
              changed: true,
              latest: row,
              message:
                "The saved report changed. Review the latest version before continuing.",
            });
          } else {
            show({
              loaded: true,
              changed: false,
              row,
              values: initial.values ?? fields(row),
              blocked: false,
              errors: {},
              message: opening
                ? ""
                : "State verified. Review the report and confirm again.",
            });
          }
          return;
        }
      }
      if (!required && !opening) {
        set(null);
        toast("Attendance is active. Confirm clock-out again to proceed.");
        return;
      }
      const body = buildClockOut(
        original,
        fresh,
        d,
        user,
        initial.row,
        initial.values,
      );
      check();
      const sizeError = clockOutSizeError(body);
      if (sizeError) {
        show({ blocked: false, message: sizeError });
        return;
      }
      sent = true;
      const result = await clockOut(body);
      check();
      const completed = completion(original, result, initial.row);
      close(result, notice(result.workReport?.operation ?? "NOT_REQUIRED"));
      // A secondary read cannot invalidate confirmed completion.
      if (required)
        await report().catch(() => {
          if (alive())
            toast(
              "Attendance completed. Refresh your report to see the latest details.",
            );
        });
      const after = await attendance().catch(() => null);
      if (
        alive() &&
        after &&
        (after.date !== completed.date ||
          (sameSession(completed, after) && after.status === "COMPLETED"))
      )
        accept(after);
    } catch (error) {
      if (!alive()) return;
      const message = error.response
        ? problem(error)
        : sent
          ? "The server response could not be confirmed."
          : "Refresh to verify Attendance and reporting status.";
      if (!sent) {
        if (required || !opening) show({ message });
        else {
          toast.error("Unable to verify Attendance. Refresh and try again.");
          await load(true);
        }
        return;
      }
      show({ busy: true, message: "Checking whether clock-out completed…" });
      try {
        const [a, b] = await Promise.allSettled([
          attendance(),
          required ? report() : Promise.resolve(null),
        ]);
        check();
        if (a.status !== "fulfilled") throw a.reason;
        const current = a.value;
        accept(current, true);
        if (b.status !== "fulfilled") throw b.reason;
        if (reconciled(original, current, b.value)) {
          close(current, "Clock-out confirmed from the latest records.");
          return;
        }
        assertActive(original, current);
        if (!required) {
          set(null);
          toast.error(message + " Attendance is still active.");
          return;
        }
        const row = verifyEvidence(current, b.value, user);
        if (!sameVersion(row, initial.row)) {
          show({
            changed: true,
            latest: row,
            message:
              message +
              " Review the new saved version. Your input is preserved.",
          });
        } else {
          show({
            blocked:
              error.response?.status === 403 || error.response?.status === 503,
            message:
              message +
              " Attendance is active. Review your input before trying again.",
          });
        }
      } catch {
        if (!alive()) return;
        refreshHistory(original.date);
        show({
          message:
            "The action is unconfirmed. Check both records again before retrying. Your text has been kept.",
        });
      }
    } finally {
      if (actionRef.current === token) {
        actionRef.current = null;
        setPending(null);
        controller.current = null;
      }
    }
  }
  return {
    form,
    open: run,
    cancel,
    change: (values) =>
      set({
        ...form,
        values,
        dirty: !sameContent(form.row ?? fields(), values),
        errors: {},
      }),
    verify: () => run(form.original, "verify"),
    finish: () => run(form.original, "send"),
    reload: () => {
      if (
        form.dirty &&
        !window.confirm(
          "Discard the local text and use the latest saved state?",
        )
      )
        return;
      set({
        original: form.original,
        row: form.latest,
        values: fields(form.latest),
        changed: false,
        loaded: true,
        blocked: false,
        message: "Latest content loaded. Confirm to continue.",
      });
    },
  };
}
