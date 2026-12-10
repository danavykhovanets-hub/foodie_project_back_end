import { Router } from "express";

import authenticate from "../middleware/authenticate.ts";
import { validateBody } from "../middleware/validate.ts";
import { uploadImage } from "../middleware/upload.ts";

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

authRouter.post("/logout", authenticate, logout);

export default authRouter;
