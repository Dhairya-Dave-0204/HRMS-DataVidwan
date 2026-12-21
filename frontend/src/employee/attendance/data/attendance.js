export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const SAMPLE_LEAVES = [
  {
    fromDate: "2026-12-08",
    toDate: "2026-12-09",
    type: "Casual Leave (CL)",
    reason: "Personal work",
    status: "Approved",
  },
  {
    fromDate: "2026-11-12",
    toDate: "2026-11-13",
    type: "Casual Leave (CL)",
    reason: "Family function",
    status: "Approved",
  },
  {
    fromDate: "2026-10-05",
    toDate: "2026-10-05",
    type: "Sick Leave (SL)",
    reason: "Fever & rest",
    status: "Approved",
  },
];

export const LATE_DATES = new Set(["2026-12-04", "2026-11-19"]);

export const dayBadgeStyle = {
  Present: "bg-success/15 text-success border-success/30",
  Late: "bg-warning/15 text-warning border-warning/30",
  Leave: "bg-error/15 text-error border-error/30",
  Holiday: "bg-accent-background text-secondary border-secondary/40",
  Weekend: "bg-background text-text-muted border-border",
  Pending: "bg-warning/15 text-warning border-warning/30",
  Upcoming: "bg-background text-text-secondary border-border",
};
