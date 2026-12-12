import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { UNAUTHORIZED_MESSAGE } from "../constants/auth.ts";
import {
  USER_NOT_FOUND_MESSAGE,
  AVATAR_REQUIRED_MESSAGE,
  INVALID_AVATAR_MESSAGE,
} from "../constants/users.ts";
import * as usersService from "../services/usersService.ts";
import { showRequestInfoLog, showRequestWarningLog } from "../utils/loggers.ts";
import type { UserIdParams } from "../validators/usersValidator.ts";

import { readFile } from "node:fs/promises";

const sendNotImplemented = (res: Response) => {
  res.status(501).json({ error: "Not implemented" });
};

export const getCurrentUser = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized request to current user profile", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const { id: userId } = req.user;

  const user = await usersService.getCurrentUser(userId);

  if (!user) {
    showRequestWarningLog("Current user not found", req, undefined, { userId });
    throw createHttpError(404, USER_NOT_FOUND_MESSAGE);
  }

  showRequestInfoLog("Current user profile fetched", req, { userId });
  res.json(user);
};

export const updateAvatar = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized avatar update request", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  if (!req.file) {
    throw createHttpError(400, AVATAR_REQUIRED_MESSAGE);
  }

  const file = await readFile(req.file.path);

  const isJpeg =
    req.file.mimetype === "image/jpeg" &&
    file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));

  const isPng =
    req.file.mimetype === "image/png" &&
    file.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

  const isWebp =
    req.file.mimetype === "image/webp" &&
    file.toString("ascii", 0, 4) === "RIFF" &&
    file.toString("ascii", 8, 12) === "WEBP";

  if (!isJpeg && !isPng && !isWebp) {
    throw createHttpError(400, INVALID_AVATAR_MESSAGE);
  }

  const userId = req.user.id;

  const updatedUser = await usersService.updateAvatar(userId, req.file.path);

  showRequestInfoLog("User avatar updated successfully", req, {
    userId,
  });

  res.status(200).json(updatedUser);
};

export const getFollowers = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog(
      "Unauthorized request to current user followers",
      req,
    );
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const { id: userId } = req.user;

  const followers = await usersService.getFollowers(userId);

  showRequestInfoLog("Current user followers fetched", req, {
    userId,
    followersCount: followers.length,
  });
  res.json(followers);
};

export const getFollowing = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog(
      "Unauthorized request to current user following",
      req,
    );
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const { id: userId } = req.user;

  const following = await usersService.getFollowing(userId);

  showRequestInfoLog("Current user following fetched", req, {
    userId,
    followingCount: following.length,
  });
  res.json(following);
};

export const getUserById = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized request to user profile", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const { id: userId } = req.params as UserIdParams;

  const user = await usersService.getUserById(userId);

  if (!user) {
    showRequestWarningLog("User not found", req, undefined, { userId });
    throw createHttpError(404, USER_NOT_FOUND_MESSAGE);
  }

  showRequestInfoLog("User profile fetched", req, { userId });
  res.json(user);
};

export const followUser = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized follow request", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const followerId = req.user.id;
  const { id: followingId } = req.params as UserIdParams;

  await usersService.followUser(followerId, followingId);

  showRequestInfoLog("User followed successfully", req, {
    followerId,
    followingId,
  });

  res.status(201).json({ followingId });
};

export const unfollowUser = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized unfollow request", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const followerId = req.user.id;
  const { id: followingId } = req.params as UserIdParams;

  await usersService.unfollowUser(followerId, followingId);

  showRequestInfoLog("User unfollowed successfully", req, {
    followerId,
    followingId,
  });

  res.status(204).send();
};
