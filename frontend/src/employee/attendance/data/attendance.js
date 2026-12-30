export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const statuses = {
  ON_LEAVE: ["On Leave", "bg-info/15 text-info border-info/30"],
  PRESENT: ["Present", "bg-success/15 text-success border-success/30"],
  HALF_DAY: ["Half Day", "bg-warning/15 text-warning border-warning/30"],
  INSUFFICIENT_HOURS: [
    "Insufficient Hours",
    "bg-warning/10 text-text-primary border-warning",
  ],
  ABSENT: ["Absent", "bg-error/15 text-error border-error/30"],
  CLOCKED_IN: ["Clocked In", "bg-primary/10 text-primary border-primary/40"],
  INCOMPLETE: [
    "Incomplete",
    "bg-background text-error border-error border-dashed",
  ],
  HOLIDAY: [
    "Holiday",
    "bg-accent-background text-secondary border-secondary/40",
  ],
  WEEKLY_OFF: ["Weekly Off", "bg-background text-text-secondary border-border"],
  PENDING: ["Pending", "bg-card text-primary border-primary/30 border-dashed"],
  NOT_ELIGIBLE: [
    "Not Eligible",
    "bg-background/50 text-text-secondary border-border border-dashed",
  ],
};
