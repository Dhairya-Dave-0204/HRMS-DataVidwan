import ApprovedLeave from "@/employee/attendance/components/ApprovedLeave";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, LogIn, LogOut, X } from "lucide-react";
import { statuses } from "@/employee/attendance/data/attendance";
import {
  clockTime,
  duration,
  elapsed,
  serverNow,
} from "@/employee/attendance/utils/calendar";

const reasons = {
  APPROVED_FULL_DAY_LEAVE:
    "Clock-in is unavailable during approved full-day leave.",
  ATTENDANCE_NOT_CONFIGURED: "Attendance is not configured for your account.",
  ELIGIBILITY_NOT_STARTED: "Your attendance eligibility has not started.",
  HOLIDAY: "Holiday",
  WEEKLY_OFF: "Weekly Off",
  ATTENDANCE_COMPLETED: "Attendance completed for today.",
};

function LiveDuration({ data }) {
  const [now, tick] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => tick(performance.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span>{duration(elapsed(data, Math.max(now, data.receivedAt)))}</span>;
}

export default function ClockControls({ clock }) {
  const { data, loading, pending, error, retry, canCreate, submit } = clock;
  const dialog = useRef(null);
  const record = data?.attendance;
  const canClockIn = !pending && !loading && data?.canClockIn;
  const canClockOut =
    !clock.reporting?.form && !pending && !loading && data?.canClockOut;

  function isEarly() {
    const local = new Date(serverNow(data)).toLocaleTimeString("en-GB", {
      timeZone: data.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return local < data.policy?.expectedClockOut;
  }

  return (
    <div className="space-y-2 pt-3 border-t border-border text-sm text-text-secondary">
      <h4 className="font-semibold text-text-primary">Today {data?.date}</h4>
      {loading && <p role="status">Checking attendance...</p>}
      {error && (
        <p role="alert" className="text-error">
          {error}{" "}
          <button type="button" className="underline" onClick={retry}>
            Retry today
          </button>
        </p>
      )}
      {data && (
        <>
          <p>
            {reasons[data.unavailableReason] ??
              (record ? "" : "Not clocked in")}
          </p>
          <ApprovedLeave leave={data.leave} />
          {record && (
            <>
              <p>
                {statuses[record.classification ?? data.status][0]}
                {record.isLate && " (Late arrival)"}
              </p>
              <p>
                In {clockTime(record.clockInAt)} / Out{" "}
                {clockTime(record.clockOutAt)} IST
              </p>
              <p className="font-bold tabular-nums text-text-primary">
                Working time{" "}
                {data.status === "CLOCKED_IN" ? (
                  <LiveDuration key={data.serverTime} data={data} />
                ) : (
                  duration(record.workingDurationSeconds)
                )}
              </p>
            </>
          )}
        </>
      )}
      {data?.workReport?.status === "UNAVAILABLE" &&
        data?.status === "CLOCKED_IN" && (
          <p role="alert">
            Report storage or permissions unavailable.{" "}
            <button
              className="underline"
              disabled={pending || loading}
              onClick={retry}
            >
              Refresh Attendance
            </button>
          </p>
        )}
      {data?.workReport?.requiredForClockOut &&
        data?.status === "CLOCKED_IN" && (
          <p>
            A daily report is required for this session.{" "}
            {data.workReport.status === "SUBMITTED"
              ? "Your submission is on file."
              : "You can complete it at clock-out."}
          </p>
        )}
      {canCreate && (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => submit("in")}
            disabled={!canClockIn}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-secondary disabled:hover:shadow-sm disabled:active:scale-100"
          >
            <LogIn size={15} />
            <span>{pending === "in" ? "Clocking in..." : "Clock In"}</span>
          </button>

          <button
            type="button"
            onClick={() => dialog.current.showModal()}
            disabled={!canClockOut}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm bg-warning hover:opacity-95 hover:shadow-md active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:opacity-45 disabled:hover:shadow-sm disabled:active:scale-100"
          >
            <LogOut size={15} />
            <span>{pending === "out" ? "Clocking out..." : "Clock Out"}</span>
          </button>
        </div>
      )}
      {canCreate && data?.canClockOut && (
        <dialog
          ref={dialog}
          aria-labelledby="early-clockout-title"
          className="m-auto w-full max-w-md bg-transparent p-4 backdrop:bg-black/50 backdrop:backdrop-blur-xs"
        >
          <div className="w-full max-w-md p-6 border shadow-2xl rounded-2xl bg-card border-border space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-warning/15 text-warning shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3
                    id="early-clockout-title"
                    className="text-base font-bold text-text-primary"
                  >
                    {isEarly()
                      ? "Early Clock Out Confirmation"
                      : "Confirm Clock Out"}
                  </h3>
                  <p className="text-xs text-text-secondary">
                    Expected clock-out is {data.policy?.expectedClockOut} IST
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => dialog.current.close()}
                aria-label="Close confirmation dialog"
                className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-text-primary hover:bg-background"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-text-secondary">
              {isEarly() ? "You are clocking out early. " : ""}Clock Out can
              only be done once per day. Are you sure you want to confirm Clock
              Out now?
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => dialog.current.close()}
                className="px-4 py-2 text-sm font-semibold transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  dialog.current.close();
                  submit("out");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-warning hover:opacity-95 hover:shadow-md active:scale-95"
              >
                <LogOut size={15} />
                <span>Confirm Clock Out</span>
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
