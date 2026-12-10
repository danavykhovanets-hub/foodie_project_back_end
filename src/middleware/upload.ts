import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import createHttpError from "http-errors";
import type { NextFunction, Request, Response } from "express";
import { removeTempFile } from "../services/cloudinary.ts";
import { isSupportedImageType, validateImage } from "../utils/image-validation.ts";

export const UPLOAD_DIR = path.resolve("uploads");
export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Files are saved temporarily to uploads/ under a unique name.
const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const multerUpload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (!isSupportedImageType(file.mimetype)) {
      return cb(createHttpError(400, "Only JPEG, PNG or WEBP images are allowed"));
    }
    cb(null, true);
  },
});

// Safety net: when the response is finished, the temporary file is removed
// even if the request failed (validation error, 403, Cloudinary error, ...).
const cleanupTempFile = (req: Request, res: Response, next: NextFunction) => {
  res.on("finish", () => {
    void removeTempFile(req.file?.path);
  });
  next();
};

// Accepts one optional image in a multipart/form-data request.
// The file is available as req.file (undefined if none was sent).
// Registration uses this helper. The avatar and recipe endpoints use image-upload.ts.
export const uploadImage = (fieldName: string) => [
  cleanupTempFile,
  multerUpload.single(fieldName),
  async (req: Request, _res: Response, next: NextFunction) => {
    if (req.file) await validateImage(req.file);
    next();
  },
];
