import { ApiResponse } from "#src/utils/ApiResponse";
import { asyncHandler } from "#src/utils/asyncHandler";

import { loginEmployee } from "#src/modules/auth/services/auth.service";

import { setRefreshTokenCookie } from "#src/modules/auth/utils/authCookie";

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;

  /*
   * Authenticate employee.
   */

  const result = await loginEmployee({
    email,
    password,
    userAgent: req.get("user-agent"),
  });

  /*
   * Set HttpOnly refresh token cookie.
   */

  setRefreshTokenCookie(res, result.refreshToken, result.expiresAt);

  /*
   * Prevent caching of authentication responses.
   */

  res.set("Cache-Control", "no-store");

  /*
   * Return safe authentication data.
   */

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresIn: result.expiresIn,
        user: result.user,
      },
      "Login successful.",
    ),
  );
});
