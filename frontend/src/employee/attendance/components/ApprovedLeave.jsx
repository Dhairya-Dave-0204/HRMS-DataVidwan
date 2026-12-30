import { label, days } from "@/employee/leaves/utils/leaveRequests";

export default function ApprovedLeave({ leave }) {
  if (!leave) return null;
  return (
    <div className="p-3 text-sm border rounded-xl bg-info/10 text-text-primary border-info/30">
      <p className="font-semibold">
        Approved leave &middot; {days(leave.approvedDays)}
      </p>
      {leave.segments.map((item) => (
        <p key={item.durationType} className="text-xs">
          {label(item.leaveType)} &middot; {label(item.durationType)} &middot;{" "}
          {item.isPaid ? "Paid" : "Unpaid"}
        </p>
      ))}
    </div>
  );
}
