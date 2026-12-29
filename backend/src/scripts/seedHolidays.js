import { HOLIDAY_TYPE_VALUES } from "#src/constants/holidayTypes";
import {
  Holiday,
  parseHolidayDate,
} from "#src/modules/holidays/models/holiday.model";
import { holidays } from "#src/scripts/data/holidays";

const fields = new Set(["name", "date", "type", "description"]);

export async function validateHolidays(input) {
  if (!Array.isArray(input))
    throw new TypeError("Holiday dataset must be an array.");
  const records = [];
  const errors = [];
  const dates = new Map();

  for (const [index, row] of input.entries()) {
    const number = index + 1;
    try {
      if (
        !row ||
        typeof row !== "object" ||
        Array.isArray(row) ||
        Object.keys(row).some((field) => !fields.has(field))
      ) {
        throw new Error(
          "Expected a holiday object with supported fields only.",
        );
      }
      const date = parseHolidayDate(row.date);
      if (dates.has(row.date)) {
        throw new Error(
          "Duplicate date " + row.date + " from record " + dates.get(row.date),
        );
      }
      dates.set(row.date, number);
      if (typeof row.name !== "string")
        throw new Error("Expected a holiday name.");
      if (!HOLIDAY_TYPE_VALUES.includes(row.type))
        throw new Error("Unsupported holiday type.");
      if (row.description != null && typeof row.description !== "string") {
        throw new Error("Description must be a string or null.");
      }
      const holiday = new Holiday({ ...row, date });
      await holiday.validate();
      records.push(holiday);
    } catch (error) {
      errors.push("Record " + number + ": " + error.message);
    }
  }
  return { records, errors };
}

export async function insertHoliday(holiday) {
  const filter = { date: holiday.date };
  let existing = await Holiday.findOne(filter).lean();
  if (!existing) {
    try {
      // A new document uses insertOne, never an update of an existing record.
      await holiday.save();
      return "inserted";
    } catch (error) {
      if (error.code !== 11000) throw error;
      // Another seed may have inserted this date between the read and save.
      existing = await Holiday.findOne(filter).lean();
      if (!existing) throw error;
    }
  }
  return existing.name === holiday.name &&
    existing.type === holiday.type &&
    (existing.description ?? null) === holiday.description
    ? "skipped"
    : "conflicts";
}

export async function seedHolidays(
  input,
  { dryRun = true, log = console.log } = {},
) {
  const summary = {
    total: Array.isArray(input) ? input.length : 0,
    validated: 0,
    inserted: 0,
    skipped: 0,
    conflicts: 0,
    invalid: 0,
    failures: 0,
  };
  let disconnect;
  let stage = "dataset validation";
  try {
    if (!Array.isArray(input)) {
      summary.invalid++;
      log("Holiday dataset must be an array.");
      return summary;
    }
    const { records, errors } = await validateHolidays(input);
    summary.validated = records.length;
    summary.invalid = errors.length;
    for (const error of errors) log(error);
    if (errors.length) return summary;

    if (dryRun) {
      for (const row of records)
        log(
          "[Dry run]",
          row.date.toISOString(),
          row.name,
          row.type,
          row.description,
        );
      return summary;
    }

    stage = "development database initialization";
    const { env } = await import("#src/config/environment");
    if (env.NODE_ENV !== "development") {
      stage = "development-only safeguard (requires NODE_ENV=development)";
      throw new Error();
    }
    const { connectDB, disconnectDB } = await import("#src/config/database");
    disconnect = disconnectDB;
    await connectDB();
    stage = "unique date index initialization";
    await Holiday.init();
    const indexes = await Holiday.listIndexes();
    if (
      !indexes.some(
        ({ key, unique }) =>
          unique && key.date === 1 && Object.keys(key).length === 1,
      )
    ) {
      throw new Error("Missing unique date index.");
    }

    for (const holiday of records) {
      stage = holiday.date.toISOString().slice(0, 10);
      const outcome = await insertHoliday(holiday);
      summary[outcome]++;
      log(stage, outcome);
    }
  } catch {
    summary.failures++;
    log("Stopped during " + stage + ". Check the database before retrying.");
  } finally {
    if (disconnect) {
      try {
        await disconnect();
      } catch {
        summary.failures++;
        log("Database disconnection failed.");
      }
    }
    log("Holiday seed summary", summary);
  }
  return summary;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--dry-run")) {
    console.error("Usage: node src/scripts/seedHolidays.js [--dry-run]");
    process.exitCode = 1;
  } else {
    const result = await seedHolidays(holidays, {
      dryRun: args.includes("--dry-run"),
    });
    if (result.invalid || result.failures) process.exitCode = 1;
  }
}
