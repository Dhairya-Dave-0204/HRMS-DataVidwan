import { ApiResponse } from "#src/utils/ApiResponse";
import { asyncHandler } from "#src/utils/asyncHandler";

import {
  annualBalances,
  leaveHistory,
  requestDetails,
} from "#src/modules/leaves/services/leaveHistory.service";

import { cancelLeaveRequest } from "#src/modules/leaves/services/leaveLifecycle.service";


import {
  getLeaveTypes,
  previewLeave,
  submitLeave,
} from "#src/modules/leaves/services/leave.service";

export const types = asyncHandler(async (req, res) => {
  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        getLeaveTypes(),
        "Leave types retrieved successfully.",
      ),
    );
});

export const preview = asyncHandler(async (req, res) => {
  const data = await previewLeave(
    req.auth.userId,
    req.validatedBody,
    req.leaveOperationTime,
  );
  res
    .status(200)
    .json(new ApiResponse(200, data, "Leave preview calculated successfully."));
});

export const apply = asyncHandler(async (req, res) => {
  const data = await submitLeave(
    req.auth.userId,
    req.validatedBody,
    req.leaveOperationTime,
  );
  res
    .status(201)
    .json(
      new ApiResponse(201, data, "Leave application submitted successfully."),
    );
});

export const balances = asyncHandler(async (req, res) => {
  const data = await annualBalances(req.auth.userId, req.leaveQuery);
  res.json(
    new ApiResponse(200, data, "Leave balances retrieved successfully."),
  );
});

export const history = asyncHandler(async (req, res) => {
  const data = await leaveHistory(req.auth.userId, req.leaveQuery);
  res.json(
    new ApiResponse(200, data, "Leave requests retrieved successfully."),
  );
});

export const details = asyncHandler(async (req, res) => {
  const data = await requestDetails(req.auth.userId, req.params.id);
  res.json(new ApiResponse(200, data, "Leave request retrieved successfully."));
});

export const cancel = asyncHandler(async (req, res) => {
  const data = await cancelLeaveRequest(req.auth.userId, req.params.id);
  res.json(new ApiResponse(200, data, "Leave request cancelled successfully."));
});
