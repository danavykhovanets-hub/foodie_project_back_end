import { once } from "node:events";
import { readFileSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { ErrorRequestHandler } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createImageUploadMiddleware } from "../middleware/image-upload.ts";

const png = readFileSync(new URL("./fixtures/upload.png", import.meta.url));
const jpeg = readFileSync(new URL("./fixtures/upload.jpg", import.meta.url));
const webp = readFileSync(new URL("./fixtures/upload.webp", import.meta.url));
const formats = [
  { data: png, filename: "image.png", contentType: "image/png" },
  { data: jpeg, filename: "image.jpg", contentType: "image/jpeg" },
  { data: webp, filename: "image.webp", contentType: "image/webp" },
];
const maxFileSize = 1024;
const pngAttachment = { filename: "image.png", contentType: "image/png" };

function createLogger() {
  return { warn: vi.fn(), error: vi.fn() };
}

describe("image upload middleware", () => {
  let directory: string;
  let app: express.Express;
  let stagedAvatar: Express.Multer.File | undefined;
  let logger: ReturnType<typeof createLogger>;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "foodies-test-"));
    logger = createLogger();
    stagedAvatar = undefined;
    const { uploadAvatar, uploadRecipeImages } = createImageUploadMiddleware({
      logger,
      maxFileSize,
      uploadDirectory: directory,
    });

    app = express();
    app.patch("/avatar", uploadAvatar, async (req, res) => {
      const files = req.files as Record<string, Express.Multer.File[]>;
      stagedAvatar = files.avatar[0];
      const data = await readFile(stagedAvatar.path);
      res.json({ size: data.length });
    });
    app.patch("/disconnect", uploadAvatar, (req) => {
      const files = req.files as Record<string, Express.Multer.File[]>;
      stagedAvatar = files.avatar[0];
    });
    app.post("/recipes", uploadRecipeImages, (req, res) => {
      res.json({ fields: Object.keys(req.files ?? {}), title: req.body.title });
    });
    app.post("/fails-after-upload", uploadAvatar, () => {
      throw new Error("Write failed");
    });
    const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
      res.status(error.statusCode ?? 500).json({ error: error.message });
    };
    app.use(errorHandler);
  });

  afterEach(async () => {
    try {
      await vi.waitFor(async () => expect(await readdir(directory)).toEqual([]));
      expect(logger.error).not.toHaveBeenCalled();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each(formats)("accepts $contentType and removes it after the response", async ({ data, ...attachment }) => {
    await request(app).patch("/avatar").attach("avatar", data, attachment)
      .expect(200, { size: data.length });
    const path = stagedAvatar?.path;
    if (!path) throw new Error("Avatar upload has not reached the handler");
    await vi.waitFor(async () => {
      await expect(readFile(path)).rejects.toMatchObject({ code: "ENOENT" });
    });
  });

  it("accepts JPEG and WebP recipe images alongside text fields", async () => {
    await request(app).post("/recipes").field("title", "Soup")
      .attach("thumb", jpeg, { filename: "thumb.jpg", contentType: "image/jpeg" })
      .attach("preview", webp, { filename: "preview.webp", contentType: "image/webp" })
      .expect(200, { fields: ["thumb", "preview"], title: "Soup" });
  });

  it("removes staged files when a client disconnects before the handler responds", async () => {
    const server = createServer(app).listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const boundary = "foodies-test-boundary";
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="avatar"; filename="image.png"\r\nContent-Type: image/png\r\n\r\n`),
      png,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const client = httpRequest({
      host: "127.0.0.1",
      port,
      path: "/disconnect",
      method: "PATCH",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "Content-Length": body.length,
      },
    });
    // Closing before a response makes Node emit a socket hang-up on the client.
    client.on("error", () => {});
    client.end(body);
    try {
      await vi.waitFor(async () => {
        const path = stagedAvatar?.path;
        if (!path) throw new Error("Avatar upload has not reached the handler");
        expect(await readFile(path)).toEqual(png);
      });
      client.destroy();
      await vi.waitFor(async () => expect(await readdir(directory)).toEqual([]));
    } finally {
      client.destroy();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
  });

  it("rejects a recipe upload with a missing preview", async () => {
    await request(app).post("/recipes").attach("thumb", png, pngAttachment)
      .expect(400, { error: 'Missing image "preview"' });
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it("rejects non-multipart requests", async () => {
    await request(app).patch("/avatar").send({ avatar: "image.png" })
      .expect(400, { error: "Expected a multipart/form-data image upload" });
  });

  it("rejects multipart requests with a missing boundary", async () => {
    await request(app).patch("/avatar").set("Content-Type", "multipart/form-data").send("invalid")
      .expect(400, { error: "Invalid multipart upload" });
  });

  it("rejects duplicate file fields", async () => {
    await request(app).patch("/avatar")
      .attach("avatar", png, pngAttachment).attach("avatar", png, pngAttachment)
      .expect(400);
  });

  it("rejects unsupported MIME types", async () => {
    await request(app).patch("/avatar")
      .attach("avatar", Buffer.from("plain text"), { filename: "image.txt", contentType: "text/plain" })
      .expect(400, { error: 'Image "avatar" must be JPEG, PNG, or WebP' });
  });

  it("rejects a file that lies about its type", async () => {
    await request(app).patch("/avatar").attach("avatar", Buffer.from("not a PNG"), pngAttachment)
      .expect(400, { error: 'Invalid image data in "avatar"' });
  });

  it.each(formats)("rejects truncated $contentType with a matching signature", async ({ data, ...attachment }) => {
    const truncated = data.subarray(0, Math.floor(data.length / 2));
    await request(app).patch("/avatar").attach("avatar", truncated, attachment)
      .expect(400, { error: 'Invalid image data in "avatar"' });
    expect(stagedAvatar).toBeUndefined();
  });

  it("rejects more than 64 recipe text fields", async () => {
    const upload = request(app).post("/recipes").attach("thumb", png, pngAttachment);
    for (let index = 0; index < 65; index++) {
      upload.field(`field-${index}`, "text");
    }
    await upload.attach("preview", png, pngAttachment)
      .expect(400, { error: "Too many fields" });
  });

  it("rejects an oversized recipe text field", async () => {
    await request(app).post("/recipes").attach("thumb", png, pngAttachment)
      .field("ingredients", "a".repeat(32 * 1024 + 1)).attach("preview", png, pngAttachment)
      .expect(400, { error: 'Field value too long: "ingredients"' });
  });

  it("rejects oversized files and removes earlier files in the same request", async () => {
    await request(app).post("/recipes").attach("thumb", png, pngAttachment)
      .attach("preview", Buffer.alloc(maxFileSize + 1), pngAttachment)
      .expect(400, { error: 'Image "preview" exceeds the 1024-byte limit' });
  });

  it("removes the temporary file when a later middleware fails", async () => {
    await request(app).post("/fails-after-upload").attach("avatar", png, pngAttachment)
      .expect(500, { error: "Write failed" });
  });
});
