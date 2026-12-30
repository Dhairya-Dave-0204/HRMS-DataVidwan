import {
  conflictText,
  days,
  label,
} from "@/employee/leaves/utils/leaveRequests";

export default function LeavePreview({ result }) {
  const {
    leaveType,
    startDate,
    endDate,
    durationType,
    calendarDays,
    chargeableDays,
    excludedDays,
    chargeableDates,
    balance,
    conflicts,
  } = result;
  return (
    <section
      aria-label="Leave preview"
      aria-live="polite"
      className="p-4 space-y-2 text-sm border rounded-xl bg-background border-border"
    >
      <h3 className="font-bold text-primary">
        {label(leaveType)} &middot; {label(durationType)}
      </h3>
      <p>
        {startDate} to {endDate}
      </p>
      <p>
        {days(calendarDays)} requested &middot; {days(chargeableDays)}{" "}
        chargeable
      </p>
      {chargeableDates.length > 0 && (
        <details>
          <summary className="cursor-pointer text-secondary">
            Chargeable dates
          </summary>
          {chargeableDates.map((item) => (
            <p key={item.date}>
              {item.date} &middot; {days(item.days)}
            </p>
          ))}
        </details>
      )}
      {excludedDays.map((item) => (
        <p key={item.date}>
          {item.date} excluded &middot;{" "}
          {item.holiday?.name || label(item.reason)}
        </p>
      ))}
      {result.isPaid ? (
        balance && (
          <p>
            Available after submission &middot;{" "}
            {days(balance.availableAfterSubmissionDays)}
          </p>
        )
      ) : (
        <p>Unpaid leave uses no paid entitlement.</p>
      )}
      {conflicts.map((item, i) => (
        <p className="text-error" key={i}>
          {conflictText(item)}
        </p>
      ))}
      {!result.canApply && !conflicts.length && (
        <p>Leave is unavailable for this selection.</p>
      )}
    </section>
  );
}
