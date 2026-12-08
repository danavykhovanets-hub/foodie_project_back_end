import { Router } from "express";

import authenticate from "../middleware/authenticate.ts";

import {
  register,
  login,
  refresh,
  logout,
} from "../controllers/authController.ts";

const authRouter = Router();

// TODO: Add validateBody middlewares
authRouter.post("/register", register);

authRouter.post("/login", login);

authRouter.post("/refresh", refresh);

authRouter.post("/logout", authenticate, logout);

export default authRouter;
