import { type Request, type Response } from "express";
import createHttpError from "http-errors";
import bcrypt from "bcrypt";

import prisma from "../../prisma/client.ts";

import { createTokens, setRefreshTokenCookie } from "../utils/tokens.ts";
import { showRequestInfoLog, showRequestWarningLog } from "../utils/loggers.ts";

import { registerUser, loginUser } from "../services/authServices.ts";

export const register = async (req: Request, res: Response) => {
  const { name, email, password } = req.body;
  const requestMetadata = {
    requestId: String(req.id),
    method: req.method,
    url: req.originalUrl,
  };

  const newUser = await registerUser({
    name,
    email,
    password,
    avatarFilePath: req.file?.path,
    requestMetadata,
  });

  showRequestInfoLog(`User ${newUser.id} added to the database.`, req);

  const { accessToken, refreshToken } = await createTokens(newUser.id);
  setRefreshTokenCookie(res, refreshToken);

  showRequestInfoLog(`User ${newUser.id} registered successfully.`, req);
  res.status(201).json({
    user: newUser,
    accessToken,
  });
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const requestMetadata = {
    requestId: String(req.id),
    method: req.method,
    url: req.originalUrl,
  };

  const user = await loginUser({ email, password, requestMetadata });

  const { accessToken, refreshToken } = await createTokens(user.id);
  setRefreshTokenCookie(res, refreshToken);

  showRequestInfoLog(`User ${user.id} logged in successfully..`, req);

  res.json({
    user,
    accessToken,
  });
};

export const refresh = async (req: Request, res: Response) => {
  // TODO: Implement tokens refresh logic here
  return res.json({ message: "Tokens refresh is not implemented" });
};

export const logout = async (req: Request, res: Response) => {
  // TODO: Implement user logout logic here
  return res.json({ message: "User logout is not implemented" });
};
