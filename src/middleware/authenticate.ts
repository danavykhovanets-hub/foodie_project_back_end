import type { Request, Response, NextFunction } from "express";
import createHttpError from "http-errors";

import prisma from "../../prisma/client.ts";

import { verifyToken } from "../utils/tokens.ts";

import {
  getRequestLogContext,
  showRequestWarningLog,
} from "../utils/loggers.ts";

const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const { authorization } = req.headers;

  if (!authorization) {
    showRequestWarningLog("Missing authorization header", req);
    throw createHttpError(401, "Missing authorization header");
  }

  const [bearer, token] = authorization.split(" ");
  if (bearer !== "Bearer" || !token) {
    showRequestWarningLog("Authorization header is not Bearer <token>", req);
    throw createHttpError(401, "Expected authorization header: Bearer <token>");
  }

  const { data, error } = verifyToken(
    token,
    "access",
    getRequestLogContext(req),
  );
  if (error || !data) {
    throw createHttpError(401, error.message);
  }

  const userId = data.sub;
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    omit: {
      password: true,
    },
  });

  if (!user) {
    showRequestWarningLog(`Auth failed: user ${userId} not found`, req);
    throw createHttpError(401, "User not found");
  }

  req.user = user;
  next();
};

export default authenticate;
