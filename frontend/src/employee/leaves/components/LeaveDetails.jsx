import { useLayoutEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useLeaveData } from "@/employee/leaves/hooks/useLeaveData";
import {
  getLeaveRequestById,
  cancelLeaveRequest,
} from "@/employee/leaves/services/leaveService";
import {
  canCancel,
  days,
  label,
  leaveError,
  timestamp,
} from "@/employee/leaves/utils/leaveRequests";
import LeaveState from "@/employee/leaves/components/LeaveState";

export default function LeaveDetails({ id, allowed, close, refresh }) {
  const dialog = useRef(null);
  const operation = useRef(null);
  const details = useLeaveData(getLeaveRequestById, id, id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => {
      operation.current = null;
      element.close();
    };
  }, []);

  async function cancel() {
    if (
      !confirming ||
      operation.current ||
      !canCancel(details.data?.request, allowed)
    )
      return;
    const token = Symbol();
    operation.current = token;
    setBusy(true);
    setError("");
    try {
      await cancelLeaveRequest(id);
      if (operation.current === token)
        toast.success("Leave request cancelled.");
    } catch (failure) {
      if (operation.current === token) setError(leaveError(failure, true));
    } finally {
      if (operation.current === token) {
        operation.current = null;
        setBusy(false);
        setConfirming(false);
        details.retry();
        refresh();
      }
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Leave request details"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) confirming ? setConfirming(false) : close();
      }}
      className="w-full max-w-md p-6 m-auto border shadow-2xl rounded-2xl bg-card border-border backdrop:bg-black/50 text-text-primary"
    >
      <div className="flex justify-between gap-2 pb-3 mb-3 border-b border-border">
        <h2 className="text-lg font-bold">Leave request details</h2>
        <button
          type="button"
          className="text-sm text-secondary underline"
          disabled={busy}
          onClick={close}
        >
          Close
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-3 text-sm text-error">
          {error}
        </p>
      )}
      <LeaveState resource={details} name="request details">
        {({ request: r }) => (
          <div className="space-y-3 text-sm wrap-anywhere">
            <h3 className="font-bold">
              {label(r.leaveType)} &middot; {label(r.status)}
            </h3>
            <p>
              {r.startDate} to {r.endDate}
            </p>
            <p>
              {label(r.durationType)} &middot; {days(r.totalDays)} &middot;{" "}
              {r.isPaid ? "Paid" : "Unpaid"}
            </p>
            <p className="whitespace-pre-wrap">{r.reason}</p>
            <details>
              <summary className="cursor-pointer text-secondary">
                Chargeable dates
              </summary>
              {r.chargeableDates.map((item) => (
                <p key={item.date}>
                  {item.date} &middot; {days(item.days)}
                </p>
              ))}
            </details>
            <p>Submitted {timestamp(r.createdAt)} IST</p>
            {r.reviewedAt && <p>Reviewed {timestamp(r.reviewedAt)} IST</p>}
            {r.reviewRemarks && (
              <p>Review remarks &middot; {r.reviewRemarks}</p>
            )}
            {r.cancelledAt && <p>Cancelled {timestamp(r.cancelledAt)} IST</p>}
            {canCancel(r, allowed) &&
              (confirming ? (
                <div
                  role="group"
                  aria-label="Confirm cancellation"
                  className="space-y-3 p-4 rounded-xl bg-background"
                >
                  <p role="alert">
                    Cancel this pending leave request? This action cannot be
                    undone.
                  </p>
                  <div className="flex flex-wrap gap-4">
                    <button
                      disabled={busy}
                      onClick={() => setConfirming(false)}
                    >
                      Keep request
                    </button>
                    <button
                      disabled={busy}
                      className="font-semibold text-error"
                      onClick={cancel}
                    >
                      {busy ? "Cancelling..." : "Confirm cancellation"}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setConfirming(true)}
                  className="font-semibold text-error"
                >
                  Cancel request
                </button>
              ))}
          </div>
        )}
      </LeaveState>
    </dialog>
  );
}
