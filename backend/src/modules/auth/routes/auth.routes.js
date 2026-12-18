import { Router } from "express";

import {
  login,
  getMe,
  refresh,
  logout,
} from "#src/modules/auth/controllers/auth.controller";

import { validateLogin } from "#src/modules/auth/validators/auth.validator";

import { authenticate } from "#src/middleware/authenticate";

import { validateOrigin } from "#src/middleware/validateOrigin";

const router = Router();

// Public authentication endpoint.

router.post("/login", validateOrigin, validateLogin, login);

// Access-token authenticated endpoint.

router.get("/me", authenticate, getMe);

// Refresh-token authenticated endpoints.

router.post("/refresh", validateOrigin, refresh);

router.post("/logout", validateOrigin, logout);

export default router;
