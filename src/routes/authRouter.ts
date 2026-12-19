import { Router } from "express";

import authenticate from "../middleware/authenticate.ts";
import { validateBody } from "../middleware/validate.ts";
import { uploadImage } from "../middleware/upload.ts";
import { clearRefreshTokenCookie } from "../utils/tokens.ts";
import { getRequestLogContext } from "../utils/loggers.ts";

import { registerSchema, loginSchema } from "../validators/authValidator.ts";

import {
  register,
  login,
  refresh,
  logout,
} from "../controllers/authController.ts";

const authRouter = Router();

authRouter.post(
  "/register",
  uploadImage("avatar"),
  validateBody(registerSchema),
  register,
);

authRouter.post("/login", validateBody(loginSchema), login);

authRouter.post("/refresh", refresh);

authRouter.post(
  "/logout",
  (req, res, next) => {
    clearRefreshTokenCookie(res, getRequestLogContext(req));
    next();
  },
  authenticate,
  logout,
);

export default authRouter;
