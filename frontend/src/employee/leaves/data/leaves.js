export const LEAVE_BALANCE_ROWS = [
  {
    id: "cl",
    type: "Casual Leave (CL)",
    credited: 8,
    carryForward: 0,
    taken: 3,
    policyNote: "Expires at year end",
  },
  {
    id: "sl",
    type: "Sick Leave (SL)",
    credited: 6,
    carryForward: 1,
    taken: 3,
    policyNote: "Up to 2 days carry forward",
  },
  {
    id: "el",
    type: "Earned Leave (EL)",
    credited: 6,
    carryForward: 3,
    taken: 4,
    policyNote: "Carry forward eligible",
  },
].map((row) => ({
  ...row,
  left: row.credited + row.carryForward - row.taken,
}));

export const totals = LEAVE_BALANCE_ROWS.reduce(
  (sum, row) => ({
    credited: sum.credited + row.credited,
    carryForward: sum.carryForward + row.carryForward,
    taken: sum.taken + row.taken,
    left: sum.left + row.left,
  }),
  { credited: 0, carryForward: 0, taken: 0, left: 0 },
);

export const DEFAULT_LEAVE_REQUESTS = [
  {
    id: "lr-003",
    type: "Casual Leave (CL)",
    fromDate: "2026-12-08",
    toDate: "2026-12-09",
    days: 2,
    reason: "Personal work",
    status: "Approved",
  },
  {
    id: "lr-001",
    type: "Casual Leave (CL)",
    fromDate: "2026-11-12",
    toDate: "2026-11-13",
    days: 2,
    reason: "Family function",
    status: "Approved",
  },
  {
    id: "lr-002",
    type: "Sick Leave (SL)",
    fromDate: "2026-10-05",
    toDate: "2026-10-05",
    days: 1,
    reason: "Fever & rest",
    status: "Approved",
  },
];
