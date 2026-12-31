import { env } from "#src/config/environment";
import { ApiResponse } from "#src/utils/ApiResponse";
import { asyncHandler } from "#src/utils/asyncHandler";
import * as attendance from "#src/modules/attendance/services/attendance.service";

export const getTodayAttendance = asyncHandler(async (req, res) => {
  const data = await attendance.getTodayAttendance(
    req.auth.userId,
    req.auth.permissions,
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, data, "Today's attendance retrieved successfully."),
    );
});

export const clockIn = asyncHandler(async (req, res) => {
  const data = await attendance.clockIn(
    req.auth.userId,
    req.auth.permissions,
    env,
  );
  return res
    .status(201)
    .json(new ApiResponse(201, data, "Clock-in successful."));
});

export const clockOut = asyncHandler(async (req, res) => {
  const data = await attendance.clockOut(
    req.auth.userId,
    req.auth.permissions,
    req.finalReport,
  );
  return res
    .status(200)
    .json(new ApiResponse(200, data, "Clock-out successful."));
});

export const getAttendanceHistory = asyncHandler(async (req, res) => {
  const data = await attendance.getAttendanceHistory(
    req.auth.userId,
    req.validatedQuery,
  );
  return res
    .status(200)
    .json(
      new ApiResponse(200, data, "Attendance history retrieved successfully."),
    );
});
