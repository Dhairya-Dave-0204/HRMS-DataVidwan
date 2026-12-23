import { ApiResponse } from "#src/utils/ApiResponse";
import { asyncHandler } from "#src/utils/asyncHandler";

import { getHolidaysByYear } from "#src/modules/holidays/services/holiday.service";

export const getHolidays = asyncHandler(async (req, res) => {
  const { year } = req.validatedQuery;

  const data = await getHolidaysByYear(year);

  return res
    .status(200)
    .json(new ApiResponse(200, data, "Holidays retrieved successfully."));
});
