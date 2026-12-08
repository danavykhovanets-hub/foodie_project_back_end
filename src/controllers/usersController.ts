import type { Request, Response } from "express";

const sendNotImplemented = (res: Response) => {
  res.status(501).json({ error: "Not implemented" });
};

export const getCurrentUser = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const updateAvatar = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const getFollowers = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const getFollowing = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const getUserById = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const followUser = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const unfollowUser = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};
