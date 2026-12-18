import { type Request, type Response } from "express";
import createHttpError, { HttpError } from "http-errors";

import {
  createTokens,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
} from "../utils/tokens.ts";
import {
  getRequestLogContext,
  showRequestInfoLog,
} from "../utils/loggers.ts";

import {
  registerUser,
  loginUser,
  refreshUserTokens,
  logoutUser,
} from "../services/authServices.ts";

export const register = async (req: Request, res: Response) => {
  const { name, email, password } = req.body;
  const requestMetadata = getRequestLogContext(req);

  const newUser = await registerUser({
    name,
    email,
    password,
    avatarFilePath: req.file?.path,
    requestMetadata,
  });

  showRequestInfoLog(`User ${newUser.id} added to the database.`, req);

  const { accessToken, refreshToken } = await createTokens(
    newUser.id,
    requestMetadata,
  );
  setRefreshTokenCookie(res, refreshToken, requestMetadata);

  showRequestInfoLog(`User ${newUser.id} registered successfully.`, req);
  res.status(201).json({
    user: newUser,
    accessToken,
  });
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const requestMetadata = getRequestLogContext(req);

  const user = await loginUser({ email, password, requestMetadata });

  const { accessToken, refreshToken } = await createTokens(
    user.id,
    requestMetadata,
  );
  setRefreshTokenCookie(res, refreshToken, requestMetadata);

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

  const requestMetadata = getRequestLogContext(req);

  try {
    const { accessToken, refreshToken: newRefreshToken } =
      await refreshUserTokens({ refreshToken, requestMetadata });
    setRefreshTokenCookie(res, newRefreshToken, requestMetadata);

    res.json({ accessToken });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      clearRefreshTokenCookie(res, requestMetadata);
    }

    throw error;
  }
};

export const logout = async (req: Request, res: Response) => {
  await logoutUser(req.user!.id);

  showRequestInfoLog(`User ${req.user!.id} logged out successfully.`, req);

  res.status(204).send();
};
