export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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
