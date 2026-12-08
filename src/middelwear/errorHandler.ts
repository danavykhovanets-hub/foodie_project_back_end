import multer from "multer";
import type { NextFunction, Request, Response } from "express";
import logger from "../logger.ts";

// 404 for any route that does not exist. Must be registered after all routes.
export const notFoundHandler = (_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
};

// Turns any thrown error into a JSON response. Must be registered last.
// In controllers just throw: throw createHttpError(404, "Recipe not found");
export const errorHandler = (
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Validation failed",
      details: {
        body: ["Invalid JSON format in request body"],
      },
    });
  }

  // Multer errors: file too large, unexpected field name, etc.
  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "File is too large (max 5 MB)"
        : `Upload error: ${err.message}`;
    return res.status(400).json({ error: message });
  }

  if (err.status && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.message });
  }

  // An external service (Cloudinary) failed.
  if (err.status === 502) {
    return res.status(502).json({ error: err.message });
  }

  if (err.code === "P2025") {
    return res.status(404).json({ error: "Resource not found" });
  }

  if (err.code === "P2002") {
    return res.status(409).json({ error: "Unique constraint violation" });
  }

  if (err.code === "P2003") {
    return res.status(400).json({ error: "Foreign key constraint failed" });
  }

  logger.error({ err }, "Unhandled error");
  res.status(500).json({ error: "Internal server error" });
};
