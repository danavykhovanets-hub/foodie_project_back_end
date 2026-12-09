import type { Response } from "express";
import jwt from "jsonwebtoken";

import prisma from "../../prisma/client.ts";

import { showRequestInfoLog } from "./loggers.ts";

export const ACCESS_TOKEN_LIFETIME = 15 * 60 * 1000;
export const REFRESH_TOKEN_LIFETIME = 7 * 24 * 60 * 60 * 1000;

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not defined");
}

export const createTokens = async (userId: string) => {
  const accessToken = jwt.sign({ type: "access" }, JWT_SECRET, {
    subject: userId,
    expiresIn: ACCESS_TOKEN_LIFETIME / 1000,
  });

  const refreshToken = jwt.sign({ type: "refresh" }, JWT_SECRET, {
    subject: userId,
    expiresIn: REFRESH_TOKEN_LIFETIME / 1000,
  });

  await prisma.refreshToken.upsert({
    where: {
      userId,
    },
    create: {
      userId,
      token: refreshToken,
    },
    update: {
      token: refreshToken,
    },
  });

  showRequestInfoLog("AccessToken and refreshToken created successfully.");
  return { accessToken, refreshToken };
};

export const setRefreshTokenCookie = (res: Response, refreshToken: string) => {
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
    maxAge: REFRESH_TOKEN_LIFETIME,
  });

  showRequestInfoLog("Refresh cookie updated.");
};
