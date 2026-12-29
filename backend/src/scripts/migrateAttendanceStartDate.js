import mongoose from "mongoose";
import { parseCalendarDate } from "#src/modules/attendance/utils/attendance.utils";

export function parseArgs(args) {
  let date;
  let dryRun = false;
  for (const arg of args) {
    if (arg === "--dry-run" && !dryRun) dryRun = true;
    else if (arg.startsWith("--date=") && !date)
      date = parseCalendarDate(arg.slice(7));
    else
      throw new Error(
        "Unsupported or repeated option. Use --date=YYYY-MM-DD [--dry-run].",
      );
  }
  if (!date) throw new Error("An explicit --date=YYYY-MM-DD is required.");
  return { date, dryRun };
}

// Use exact BSON types so even malformed non-null values stay untouched.
const missing = {
  $expr: { $in: [{ $type: "$attendanceStartDate" }, ["missing", "null"]] },
};

async function counts(collection) {
  const pending = await collection.countDocuments(missing);
  const total = await collection.countDocuments({});
  return { pending, configured: total - pending };
}

export async function migrate({ date, dryRun }, database, log = console.log) {
  try {
    await database.connectDB();
    // Native collection access avoids model auto-creation and indexing during inspection.
    const employees = database.employees();
    const before = await counts(employees);
    log(dryRun ? "Dry run" : "Migration", date.toISOString(), before);
    if (!before.pending) log("No employees require migration.");
    if (dryRun || !before.pending) return;

    const { matchedCount, modifiedCount } = await employees.updateMany(
      missing,
      { $set: { attendanceStartDate: date } },
    );
    const after = await counts(employees);
    log("Migration result", { matchedCount, modifiedCount, ...after });
    if (
      matchedCount !== modifiedCount ||
      after.pending ||
      after.configured < before.configured + modifiedCount
    ) {
      throw new Error("Unexpected employee counts after migration.");
    }
  } finally {
    await database.disconnectDB();
  }
}

if (import.meta.main) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  if (options) {
    const { env } = await import("#src/config/environment");
    if (env.NODE_ENV !== "development") {
      console.error(
        "Attendance eligibility migration requires development mode.",
      );
      process.exitCode = 1;
    } else {
      const { connectDB, disconnectDB } = await import("#src/config/database");
      try {
        await migrate(options, {
          connectDB,
          disconnectDB,
          employees: () => mongoose.connection.db.collection("employees"),
        });
      } catch {
        console.error(
          "Eligibility migration or verification failed. Review counts before retrying.",
        );
        process.exitCode = 1;
      }
    }
  }
}
