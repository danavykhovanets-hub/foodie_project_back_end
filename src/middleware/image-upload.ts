import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { RequestHandler } from "express";
import createHttpError, { isHttpError } from "http-errors";
import multer from "multer";
import type { Logger } from "pino";
import sharp from "sharp";

import { createUploadDirectory, removeUploadDirectory } from "../utils/temporary-uploads.ts";

const signatures = new Map([
  ["image/jpeg", [{ offset: 0, bytes: Buffer.from([0xff, 0xd8, 0xff]) }]],
  ["image/png", [{ offset: 0, bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }]],
  ["image/webp", [{ offset: 0, bytes: Buffer.from("RIFF") }, { offset: 8, bytes: Buffer.from("WEBP") }]],
]);

const maxImagePixels = 16_000_000;
const maxTextFieldSize = 32 * 1024;
const maxRecipeTextFields = 64;

const defaultUploadDirectory = fileURLToPath(new URL("../../uploads/", import.meta.url));

interface ImageUploadOptions {
  logger: Pick<Logger, "warn" | "error">;
  maxFileSize?: number;
  uploadDirectory?: string;
}

async function validateImage(file: Express.Multer.File) {
  const content = await readFile(file.path);
  const matchesType = signatures.get(file.mimetype)?.every(({ offset, bytes }) =>
    content.subarray(offset, offset + bytes.length).equals(bytes),
  );
  const invalidImage = `Invalid image data in "${file.fieldname}"`;

  if (!matchesType) {
    throw createHttpError(400, invalidImage);
  }

  try {
    // Metadata alone can succeed on an image with missing or damaged pixels.
    await sharp(content, {
      animated: true,
      failOn: "warning",
      limitInputPixels: maxImagePixels,
    }).stats();
  } catch {
    throw createHttpError(400, invalidImage);
  }
}

function normalizeUploadError(error: unknown, maxFileSize: number) {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return createHttpError(400, `Image "${error.field}" exceeds the ${maxFileSize}-byte limit`);
    }
    return createHttpError(400, error.field ? `${error.message}: "${error.field}"` : error.message);
  }

  if (error instanceof Error && /^(Multipart: |Unexpected end of (form|file)$|Malformed part header$)/.test(error.message)) {
    return createHttpError(400, "Invalid multipart upload");
  }

  return error;
}

export function createImageUploadMiddleware({
  logger,
  maxFileSize = 5 * 1024 * 1024,
  uploadDirectory = defaultUploadDirectory,
}: ImageUploadOptions) {
  if (!Number.isSafeInteger(maxFileSize) || maxFileSize < 1) {
    throw new RangeError("maxFileSize must be a positive integer");
  }

  function requireImages(fields: readonly string[], maxTextFields: number): RequestHandler {
    return async (req, res, next) => {
      let directory: string | undefined;
      async function cleanup() {
        if (!directory) return;
        try {
          await removeUploadDirectory(directory);
        } catch (error) {
          logger.error({ err: error }, "Failed to clean up temporary image uploads");
        }
      }

      try {
        if (!req.is("multipart/form-data")) {
          throw createHttpError(400, "Expected a multipart/form-data image upload");
        }

        directory = await createUploadDirectory(uploadDirectory);
        if (res.destroyed) {
          await cleanup();
          return;
        }

        const parse = multer({
          storage: multer.diskStorage({
            destination: directory,
            filename: (_req, _file, callback) => callback(null, randomUUID()),
          }),
          limits: {
            fileSize: maxFileSize,
            fields: maxTextFields,
            fieldSize: maxTextFieldSize,
            parts: maxTextFields + fields.length,
          },
          fileFilter: (_req, file, callback) => {
            if (!signatures.has(file.mimetype)) {
              callback(createHttpError(400, `Image "${file.fieldname}" must be JPEG, PNG, or WebP`));
              return;
            }
            callback(null, true);
          },
        }).fields(fields.map((name) => ({ name, maxCount: 1 })));

        await new Promise<void>((resolve, reject) => {
          parse(req, res, (error?: unknown) => {
            if (error) reject(error);
            else resolve();
          });
        });

        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        for (const field of fields) {
          const file = files?.[field]?.[0];
          if (!file) throw createHttpError(400, `Missing image "${field}"`);
          await validateImage(file);
        }

        if (res.destroyed) {
          await cleanup();
          return;
        }
      } catch (cause) {
        await cleanup();
        if (res.destroyed) return;
        const error = normalizeUploadError(cause, maxFileSize);
        if (isHttpError(error) && error.statusCode === 400) {
          logger.warn({ err: error }, "Image upload rejected");
        } else {
          logger.error({ err: error }, "Could not process image upload");
        }
        next(error);
        return;
      }

      function cleanupOnResponse() {
        res.off("finish", cleanupOnResponse);
        res.off("close", cleanupOnResponse);
        void cleanup();
      }

      res.once("finish", cleanupOnResponse);
      res.once("close", cleanupOnResponse);
      next();
    };
  }

  return {
    uploadAvatar: requireImages(["avatar"], 0),
    uploadRecipeImages: requireImages(["thumb", "preview"], maxRecipeTextFields),
  };
}
