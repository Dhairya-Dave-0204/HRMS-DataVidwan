import { ApiResponse } from "#src/utils/ApiResponse";
import { asyncHandler } from "#src/utils/asyncHandler";
import { getLeaveTypes, previewLeave, submitLeave } from "#src/modules/leaves/services/leave.service";

export const types = asyncHandler(async (req, res) => {
  res.status(200).json(new ApiResponse(200, getLeaveTypes(), "Leave types retrieved successfully."));
});

export const preview = asyncHandler(async (req, res) => {
  const data = await previewLeave(req.auth.userId, req.validatedBody, req.leaveOperationTime);
  res.status(200).json(new ApiResponse(200, data, "Leave preview calculated successfully."));
});

export const apply = asyncHandler(async (req, res) => {
  const data = await submitLeave(req.auth.userId, req.validatedBody, req.leaveOperationTime);
  res.status(201).json(new ApiResponse(201, data, "Leave application submitted successfully."));
});
