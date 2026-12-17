import { Router } from "express";

import { login } from "#src/modules/auth/controllers/auth.controller";

import { validateLogin } from "#src/modules/auth/validators/auth.validator";

const router = Router();

router.post("/login", validateLogin, login);

export default router;
