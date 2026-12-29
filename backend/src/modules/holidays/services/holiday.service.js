import { Holiday } from "#src/modules/holidays/models/holiday.model";

const serializeHoliday = (holiday) => ({
  id: holiday._id.toString(),
  name: holiday.name,
  date: holiday.date.toISOString().slice(0, 10),
  type: holiday.type,
  description: holiday.description ?? null,
});

export const getHolidaysByYear = async (year) => {
  const startDate = new Date(Date.UTC(year, 0, 1));
  const endDate = new Date(Date.UTC(year + 1, 0, 1));

  const holidays = await Holiday.find({
    date: {
      $gte: startDate,
      $lt: endDate,
    },
  })
    .select("_id name date type description")
    .sort({ date: 1 })
    .lean();

  return {
    year,
    holidays: holidays.map(serializeHoliday),
  };
};

export async function isOrganizationHoliday(date, session = null) {
  return Boolean(await Holiday.exists({ date }).session(session));
}

export function getHolidaysByDateRange(start, endExclusive, session = null) {
  return Holiday.find({ date: { $gte: start, $lt: endExclusive } })
    .session(session)
    .select("_id name date type")
    .sort({ date: 1 })
    .lean();
}
