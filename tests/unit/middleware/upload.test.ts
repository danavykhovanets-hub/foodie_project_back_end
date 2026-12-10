// Example: testing the image upload with Cloudinary replaced by a mock
// (no real upload, no internet, no spent Cloudinary quota).
import fs from "node:fs";
import express from "express";
import request from "supertest";
import { v2 as cloudinary } from "cloudinary";
import { describe, expect, it, vi } from "vitest";
import { UPLOAD_DIR, uploadImage } from "../../../src/middleware/upload.ts";
import {
  deleteFromCloudinary,
  uploadToCloudinary,
} from "../../../src/services/cloudinary.ts";
import { errorHandler } from "../../../src/middleware/errorHandler.ts";

const FAKE_URL =
  "https://res.cloudinary.com/test/image/upload/v1/foodies/recipes/photo.png";
const FAKE_PUBLIC_ID = "foodies/recipes/photo";

vi.mock("cloudinary", () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload: vi.fn(async () => ({
        secure_url: FAKE_URL,
        public_id: FAKE_PUBLIC_ID,
      })),
      destroy: vi.fn(async () => ({ result: "ok" })),
    },
  },
}));

// A tiny app with one upload route, the same way real routes will use the middleware.
const app = express();
app.post("/upload", ...uploadImage("thumb"), async (req, res) => {
  const image = req.file
    ? await uploadToCloudinary(req.file.path, "recipes")
    : null;
  res
    .status(201)
    .json({ url: image?.url ?? null, publicId: image?.publicId ?? null });
});
app.use(errorHandler);

// A valid 1x1 PNG image.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

// Gives the response "finish" hook a moment to delete the temp file.
const tempFiles = async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
  return fs.readdirSync(UPLOAD_DIR).filter((name) => name !== ".gitkeep");
};

describe("Image upload", () => {
  it("uploads an image, returns the Cloudinary URL and removes the temp file", async () => {
    const response = await request(app)
      .post("/upload")
      .attach("thumb", PNG, "photo.png");

    expect(response.status).toBe(201);
    expect(response.body.url).toBe(FAKE_URL);
    expect(response.body.publicId).toBe(FAKE_PUBLIC_ID);
    expect(cloudinary.uploader.upload).toHaveBeenCalledWith(
      expect.stringContaining("uploads"),
      { folder: "foodies/recipes" },
    );
    expect(await tempFiles()).toEqual([]);
  });

  it("works without a file (image is optional)", async () => {
    const response = await request(app)
      .post("/upload")
      .field("title", "No photo");

    expect(response.status).toBe(201);
    expect(response.body.url).toBeNull();
  });

  it("rejects a non-image file with 400", async () => {
    const response = await request(app)
      .post("/upload")
      .attach("thumb", Buffer.from("not an image"), "notes.txt");

    expect(response.status).toBe(400);
    expect(await tempFiles()).toEqual([]);
  });

  it("returns 502 and still removes the temp file when Cloudinary fails", async () => {
    vi.mocked(cloudinary.uploader.upload).mockRejectedValueOnce(
      new Error("network down"),
    );

    const response = await request(app)
      .post("/upload")
      .attach("thumb", PNG, "photo.png");

    expect(response.status).toBe(502);
    expect(response.body.error).toBe("Image upload to Cloudinary failed");
    expect(await tempFiles()).toEqual([]);
  });
});

describe("Image deletion", () => {
  it("deletes an image from Cloudinary by its public id", async () => {
    await deleteFromCloudinary(FAKE_PUBLIC_ID);

    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(FAKE_PUBLIC_ID);
  });

  it("does nothing when there is no public id (e.g. seeded recipes)", async () => {
    vi.mocked(cloudinary.uploader.destroy).mockClear();

    await deleteFromCloudinary(null);

    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
  });

  it("does not throw when Cloudinary fails to delete", async () => {
    vi.mocked(cloudinary.uploader.destroy).mockRejectedValueOnce(
      new Error("network down"),
    );

    await expect(deleteFromCloudinary(FAKE_PUBLIC_ID)).resolves.toBeUndefined();
  });
});
