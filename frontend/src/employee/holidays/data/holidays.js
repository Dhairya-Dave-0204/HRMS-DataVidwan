export const HOLIDAYS_MAP = {
  "2026-01-01": { name: "New Year's Day", type: "National Holiday" },
  "2026-01-14": { name: "Makar Sankranti / Pongal", type: "Festival" },
  "2026-01-26": { name: "Republic Day", type: "National Holiday" },
  "2026-02-15": { name: "Maha Shivaratri", type: "Optional" },
  "2026-03-04": { name: "Holi", type: "Festival" },
  "2026-04-03": { name: "Good Friday", type: "Optional" },
  "2026-05-01": {
    name: "Maharashtra Day / Labour Day",
    type: "National Holiday",
  },
  "2026-08-15": { name: "Independence Day", type: "National Holiday" },
  "2026-08-28": { name: "Raksha Bandhan", type: "Festival" },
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

export const holidays = Object.entries(HOLIDAYS_MAP).map(([iso, holiday]) => {
  const date = new Date(iso + "T00:00:00");
  return {
    ...holiday,
    iso,
    date: date.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }),
    day: date.toLocaleDateString("en-US", { weekday: "long" }),
    month: date.toLocaleDateString("en-US", { month: "long" }),
  };
});

export const annualHolidays = holidays.filter(({ iso }) =>
  iso.startsWith("2026-"),
);

export function upcomingHolidays(today, limit) {
  return holidays.filter(({ iso }) => iso >= today).slice(0, limit);
}
