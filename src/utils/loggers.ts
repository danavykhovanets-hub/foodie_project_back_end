import type { Request } from "express";
import logger from "../logger.ts";

type LogLevel = "info" | "warn" | "error";

const showRequestLog = (
  level: LogLevel,
  message: string,
  req?: Request,
  error?: unknown,
  context?: Record<string, unknown>,
) => {
  logger[level](
    {
      ...context,
      ...(req && {
        requestId: req.id,
        method: req.method,
        url: req.originalUrl,
      }),
      ...(error !== undefined && { error }),
    },
    message,
  );
};

export const showRequestWarningLog = (
  message: string,
  req?: Request,
  error?: unknown,
  context?: Record<string, unknown>,
) => showRequestLog("warn", message, req, error, context);

export const showRequestErrorLog = (
  message: string,
  req?: Request,
  error?: unknown,
  context?: Record<string, unknown>,
) => showRequestLog("error", message, req, error, context);

export const showRequestInfoLog = (
  message: string,
  req?: Request,
  context?: Record<string, unknown>,
) => showRequestLog("info", message, req, undefined, context);
