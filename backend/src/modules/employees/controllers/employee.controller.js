import { ApiResponse } from "#src/utils/ApiResponse";
import { asyncHandler } from "#src/utils/asyncHandler";

import {
  getEmployeeProfile,
  updateEmployeeProfile,
  getEmployeeDirectory,
  getDirectoryEmployeeById,
} from "#src/modules/employees/services/employee.service";

/*
 * Retrieve own employee profile.
 */

export const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await getEmployeeProfile(req.auth);

  return res
    .status(200)
    .json(
      new ApiResponse(200, profile, "Employee profile retrieved successfully."),
    );
});

/*
 * Update own employee profile.
 */

export const updateMyProfile = asyncHandler(async (req, res) => {
  const profile = await updateEmployeeProfile(req.auth, req.validatedBody);

  return res
    .status(200)
    .json(
      new ApiResponse(200, profile, "Employee profile updated successfully."),
    );
});

/*
 * Retrieve the Employee directory.
 */

export const getDirectory = asyncHandler(async (req, res) => {
  const directory = await getEmployeeDirectory(req.validatedQuery);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        directory,
        "Employee directory retrieved successfully.",
      ),
    );
});

/*
 * Retrieve individual employee directory details.
 */

export const getDirectoryEmployee = asyncHandler(async (req, res) => {
  const employee = await getDirectoryEmployeeById(req.validatedParams.id);

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        employee,
        "Employee details retrieved successfully.",
      ),
    );
});
