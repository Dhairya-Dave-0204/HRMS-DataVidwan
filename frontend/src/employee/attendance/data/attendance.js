export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const HOLIDAYS_MAP = {
  "2026-01-01": { name: "New Year's Day", type: "National Holiday" },
  "2026-01-14": { name: "Makar Sankranti", type: "Festival" },
  "2026-01-26": { name: "Republic Day", type: "National Holiday" },
  "2026-03-04": { name: "Holi", type: "Festival" },
  "2026-04-03": { name: "Good Friday", type: "Optional" },
  "2026-05-01": { name: "Labour Day", type: "National Holiday" },
  "2026-08-15": { name: "Independence Day", type: "National Holiday" },
  "2026-09-14": { name: "Ganesh Chaturthi", type: "Festival" },
  "2026-10-02": { name: "Gandhi Jayanti", type: "National Holiday" },
  "2026-10-20": { name: "Dussehra", type: "Festival" },
  "2026-11-08": { name: "Diwali", type: "Festival" },
  "2026-11-24": { name: "Guru Nanak Jayanti", type: "Optional" },
  "2026-12-25": { name: "Christmas Day", type: "National Holiday" },
  "2026-12-31": { name: "Year-End Company Off", type: "Optional" },
  "2027-01-01": { name: "New Year's Day", type: "National Holiday" },
  "2027-01-14": { name: "Makar Sankranti", type: "Festival" },
};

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
