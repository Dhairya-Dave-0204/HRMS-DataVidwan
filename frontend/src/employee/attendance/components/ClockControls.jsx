import { useState } from "react";
import { AlertTriangle, LogIn, LogOut, X } from "lucide-react";
import toast from "react-hot-toast";
import { getOffsetIsoDate } from "@/utils/date.utils";
import {
  WORK_LOG_STORAGE_KEY,
  readWorkLog,
} from "@/employee/dashboard/utils/dashboard.utils";

export default function ClockControls({ today, workLog, onChange }) {
  const [earlyClockOutTime, setEarlyClockOutTime] = useState("");
  const hasClockedInToday = Boolean(workLog.checkInTime);
  const hasClockedOutToday = Boolean(workLog.checkOutTime);
  const canClockIn = !workLog.isClockedIn && !hasClockedInToday;
  const canClockOut = workLog.isClockedIn && !hasClockedOutToday;

  function saveClock(clockIn, now) {
    const current = readWorkLog(today);
    if (
      today !== getOffsetIsoDate() ||
      current.checkInTime !== workLog.checkInTime ||
      current.checkOutTime !== workLog.checkOutTime
    ) {
      onChange(current);
      setEarlyClockOutTime("");
      toast.error("Attendance changed. Please check the current status.");
      return;
    }

    const next = {
      date: today,
      isClockedIn: clockIn,
      checkInTime: clockIn ? now : workLog.checkInTime,
      checkOutTime: clockIn ? null : now,
    };
    try {
      localStorage.setItem(WORK_LOG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      toast.error("Could not save attendance on this device.");
      return;
    }
    onChange(next);
    setEarlyClockOutTime("");
    toast.success((clockIn ? "Clocked in at " : "Clocked out at ") + now);
  }

  function recordTime(clockIn) {
    const date = new Date();
    const time = date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    if (!clockIn && date.getHours() < 17) {
      setEarlyClockOutTime(time);
      return;
    }
    saveClock(clockIn, time);
  }

  return (
    <>
      <div className="space-y-2 pt-3 border-t border-border">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => recordTime(true)}
            disabled={!canClockIn}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm bg-secondary hover:bg-secondary-hover hover:shadow-md active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-secondary disabled:hover:shadow-sm disabled:active:scale-100"
          >
            <LogIn size={15} />
            <span>
              {hasClockedInToday ? `In (${workLog.checkInTime})` : "Clock In"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => recordTime(false)}
            disabled={!canClockOut}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white transition-all duration-200 rounded-xl shadow-sm bg-warning hover:opacity-95 hover:shadow-md active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:opacity-45 disabled:hover:shadow-sm disabled:active:scale-100"
          >
            <LogOut size={15} />
            <span>
              {hasClockedOutToday
                ? `Out (${workLog.checkOutTime})`
                : "Clock Out"}
            </span>
          </button>
        </div>

        {hasClockedInToday && hasClockedOutToday && (
          <p className="text-[11px] font-medium text-center text-text-muted">
            Today&apos;s Clock In &amp; Clock Out completed (1 time per day).
          </p>
        )}
      </div>
      {earlyClockOutTime && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="early-clockout-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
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
                    Early Clock Out Confirmation
                  </h3>
                  <p className="text-xs text-text-secondary">
                    Current time is {earlyClockOutTime} (before 5:00 PM)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setEarlyClockOutTime("")}
                aria-label="Close confirmation dialog"
                className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-text-primary hover:bg-background"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-sm text-text-secondary">
              You are attempting to clock out before <strong>5:00 PM</strong>.
              Clock Out can only be done once per day. Are you sure you want to
              confirm Clock Out now?
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEarlyClockOutTime("")}
                className="px-4 py-2 text-sm font-semibold transition-colors border rounded-xl cursor-pointer bg-background border-border text-text-secondary hover:text-text-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveClock(false, earlyClockOutTime)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-warning hover:opacity-95 hover:shadow-md active:scale-95"
              >
                <LogOut size={15} />
                <span>Confirm Clock Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
