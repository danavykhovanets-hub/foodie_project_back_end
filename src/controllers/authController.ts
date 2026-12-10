import { type Request, type Response } from "express";
import createHttpError, { HttpError } from "http-errors";

import {
  createTokens,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "../utils/tokens.ts";
import { showRequestInfoLog } from "../utils/loggers.ts";

import {
  registerUser,
  loginUser,
  refreshUserTokens,
  logoutUser,
} from "../services/authServices.ts";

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
  const refreshToken = req.cookies.refreshToken;
  if (!refreshToken) {
    throw createHttpError(401, "Refresh token is not provided");
  }

  const requestMetadata = {
    requestId: String(req.id),
    method: req.method,
    url: req.originalUrl,
  };

  try {
    const { accessToken, refreshToken: newRefreshToken } =
      await refreshUserTokens({ refreshToken, requestMetadata });
    setRefreshTokenCookie(res, newRefreshToken);

    res.json({ accessToken });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      clearRefreshTokenCookie(res);
    }

    throw error;
  }
};

export const logout = async (req: Request, res: Response) => {
  await logoutUser(req.user!.id);

  showRequestInfoLog(`User ${req.user!.id} logged out successfully.`);

  clearRefreshTokenCookie(res);
  res.status(204).send();
};
