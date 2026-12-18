import type { Response } from "express";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import prisma from "../../prisma/client.ts";

import {
  showRequestInfoLog,
  showRequestWarningLog,
  type RequestLogContext,
} from "./loggers.ts";

export const ACCESS_TOKEN_LIFETIME = 15 * 60 * 1000;
export const REFRESH_TOKEN_LIFETIME = 7 * 24 * 60 * 60 * 1000;

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not defined");
}

export const createTokens = async (
  userId: string,
  context?: RequestLogContext,
) => {
  // Two tokes created the same second will be identical. To prevent this we use jti part.
  const accessToken = jwt.sign(
    { type: "access", jti: randomUUID() },
    JWT_SECRET,
    {
      subject: userId,
      expiresIn: ACCESS_TOKEN_LIFETIME / 1000,
    },
  );

  const refreshToken = jwt.sign(
    { type: "refresh", jti: randomUUID() },
    JWT_SECRET,
    {
      subject: userId,
      expiresIn: REFRESH_TOKEN_LIFETIME / 1000,
    },
  );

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

  showRequestInfoLog(
    "AccessToken and refreshToken created successfully.",
    undefined,
    context,
  );
  return { accessToken, refreshToken };
};

export const verifyToken = (
  token: string,
  type = "refresh",
  context?: RequestLogContext,
) => {
  try {
    const payload = jwt.verify(token, JWT_SECRET);

    if (typeof payload === "string" || !payload.sub) {
      showRequestWarningLog(
        "Token payload must contain sub",
        undefined,
        undefined,
        context,
      );
      throw new Error("Invalid token");
    }

    if (!payload.type || payload.type !== type) {
      showRequestWarningLog(
        "Invalid token type",
        undefined,
        undefined,
        {
          ...context,
          expectedType: type,
          tokenType: payload.type,
        },
      );
      throw new Error("Invalid token");
    }

    if (!payload.jti || typeof payload.jti !== "string") {
      throw new Error("Invalid token");
    }

    return {
      data: payload,
      error: null,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error : new Error("Invalid token"),
      data: null,
    };
  }
};

const refreshCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite:
    process.env.NODE_ENV === "production"
      ? ("none" as const)
      : ("strict" as const),
};

export const setRefreshTokenCookie = (
  res: Response,
  refreshToken: string,
  context?: RequestLogContext,
) => {
  res.cookie("refreshToken", refreshToken, {
    ...refreshCookieOptions,
    maxAge: REFRESH_TOKEN_LIFETIME,
  });

  showRequestInfoLog("Refresh cookie updated.", undefined, context);
};

export const clearRefreshTokenCookie = (
  res: Response,
  context?: RequestLogContext,
) => {
  res.clearCookie("refreshToken", refreshCookieOptions);
  showRequestInfoLog("Refresh cookie removed.", undefined, context);
};
