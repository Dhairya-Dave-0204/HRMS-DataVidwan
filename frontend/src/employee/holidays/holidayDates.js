const organizationDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function getOrganizationDate(now = new Date()) {
  const parts = Object.fromEntries(
    organizationDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return [parts.year, parts.month, parts.day].join("-");
}

const dateLabel = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "2-digit", year: "numeric",
});
const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" });
const month = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long" });

export function presentHoliday(holiday, today) {
  const date = new Date(holiday.date + "T00:00:00Z");
  return {
    ...holiday,
    dateLabel: dateLabel.format(date),
    day: weekday.format(date),
    month: month.format(date),
    status: holiday.date >= today ? "Upcoming" : "Completed",
  };
}
