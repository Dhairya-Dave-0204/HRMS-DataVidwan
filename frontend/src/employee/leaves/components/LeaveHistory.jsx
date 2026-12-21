import { CheckCircle2, Clock } from "lucide-react";

export default function LeaveHistory({ requests }) {
  return (
    <section className="p-6 border shadow-sm lg:col-span-7 rounded-2xl bg-card border-border space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-border">
        <h2 className="text-lg font-bold text-text-primary">
          Leave Requests History
        </h2>
        <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-accent-background text-secondary">
          {requests.length} Requests
        </span>
      </div>

      <div className="space-y-3">
        {requests.map((req) => (
          <div
            key={req.id}
            className="flex flex-wrap items-center justify-between gap-3 p-4 border rounded-xl bg-background border-border"
          >
            <div>
              <p className="text-sm font-bold text-text-primary">
                {req.type}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {req.fromDate} to {req.toDate} ({req.days} day
                {req.days > 1 ? "s" : ""})
              </p>
              <p className="mt-1 text-xs text-text-muted">{req.reason}</p>
            </div>

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full ${
                req.status === "Approved"
                  ? "bg-success/15 text-success"
                  : "bg-warning/15 text-warning"
              }`}
            >
              {req.status === "Approved" ? (
                <CheckCircle2 size={12} />
              ) : (
                <Clock size={12} />
              )}
              {req.status}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
