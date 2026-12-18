import { Router } from "express";

import { INVALID_AVATAR_MESSAGE } from "../constants/users.ts";

import {
  getCurrentUser,
  updateAvatar,
  getFollowers,
  getFollowing,
  getUserById,
  followUser,
  unfollowUser,
  getProfileFollowers,
  getProfileFollowing,
} from "../controllers/usersController.ts";

import authenticate from "../middleware/authenticate.ts";
import { validateParams, validateQuery } from "../middleware/validate.ts";

import {
  userIdParamsSchema,
  userConnectionsQuerySchema,
} from "../validators/usersValidator.ts";

import { uploadImage } from "../middleware/upload.ts";

const usersRouter = Router();

usersRouter.get("/me", authenticate, getCurrentUser);

usersRouter.patch(
  "/me/avatar",
  authenticate,
  uploadImage("avatar", INVALID_AVATAR_MESSAGE),
  updateAvatar,
);

usersRouter.get("/me/followers", authenticate, getFollowers);
usersRouter.get("/me/following", authenticate, getFollowing);

usersRouter.get(
  "/:id/followers",
  authenticate,
  validateParams(userIdParamsSchema),
  validateQuery(userConnectionsQuerySchema),
  getProfileFollowers,
);

usersRouter.get(
  "/:id/following",
  authenticate,
  validateParams(userIdParamsSchema),
  validateQuery(userConnectionsQuerySchema),
  getProfileFollowing,
);

usersRouter.get(
  "/:id",
  authenticate,
  validateParams(userIdParamsSchema),
  getUserById,
);

usersRouter.post(
  "/:id/follow",
  authenticate,
  validateParams(userIdParamsSchema),
  followUser,
);

usersRouter.delete(
  "/:id/follow",
  authenticate,
  validateParams(userIdParamsSchema),
  unfollowUser,
);

export default usersRouter;
