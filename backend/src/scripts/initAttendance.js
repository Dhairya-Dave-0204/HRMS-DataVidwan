import { env } from "#src/config/environment";
import { connectDB, disconnectDB } from "#src/config/database";
import { Attendance } from "#src/modules/attendance/models/attendance.model";

if (env.NODE_ENV !== "development") {
  console.error("Attendance initialization requires development mode.");
  process.exitCode = 1;
} else {
  try {
    await connectDB();
    await Attendance.init();
    const indexes = await Attendance.listIndexes();
    const expected = indexes.find(
      ({ key }) =>
        Object.keys(key).join(",") === "employeeId,date" &&
        key.employeeId === 1 &&
        key.date === 1,
    );
    if (
      !expected?.unique ||
      expected.partialFilterExpression ||
      expected.sparse
    ) {
      throw new Error("Missing or incompatible index.");
    }
    console.log("Verified unique attendances index:", expected.key);
    console.log("Attendance documents:", await Attendance.countDocuments({}));
  } catch (error) {
    console.error(
      "Attendance initialization failed. Check connectivity, existing indexes and duplicate dates.",
      Number.isInteger(error.code) ? error.code : "",
    );
    process.exitCode = 1;
  } finally {
    try {
      await disconnectDB();
    } catch {
      console.error("Database disconnection failed.");
      process.exitCode = 1;
    }
  }
}
