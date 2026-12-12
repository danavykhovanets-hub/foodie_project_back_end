import { readFileSync } from "node:fs";
import request from "supertest";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";
import { createTokens } from "../../../src/utils/tokens.ts";
import { MAX_FILE_SIZE } from "../../../src/middleware/upload.ts";

import {
  AVATAR_REQUIRED_MESSAGE,
  INVALID_AVATAR_MESSAGE,
  USER_NOT_FOUND_MESSAGE,
} from "../../../src/constants/users.ts";

const { uploadMock, destroyMock } = vi.hoisted(() => ({
  uploadMock: vi.fn(),
  destroyMock: vi.fn(),
}));

vi.mock("cloudinary", () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload: uploadMock,
      destroy: destroyMock,
    },
  },
}));

const PHOTO = readFileSync(
  new URL("../../fixtures/avatar.jpg", import.meta.url),
);

const TEST_EMAIL = "avatar.update@example.com";

const OLD_AVATAR = "https://example.com/old.jpg";
const OLD_PUBLIC_ID = "foodies/avatars/old";

const NEW_AVATAR = "https://example.com/new.jpg";
const NEW_PUBLIC_ID = "foodies/avatars/new";

describe("PATCH /users/me/avatar", () => {
  let userId: string;
  let accessToken: string;

  beforeAll(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    const user = await prisma.user.create({
      data: {
        name: "Avatar Test User",
        email: TEST_EMAIL,
        password: "hashed-password",
      },
    });

    userId = user.id;

    const tokens = await createTokens(userId);
    accessToken = tokens.accessToken;
  });

  beforeEach(async () => {
    vi.resetAllMocks();

    uploadMock.mockResolvedValue({
      secure_url: NEW_AVATAR,
      public_id: NEW_PUBLIC_ID,
    });

    destroyMock.mockResolvedValue({ result: "ok" });

    await prisma.user.update({
      where: { id: userId },
      data: {
        avatar: OLD_AVATAR,
        avatarPublicId: OLD_PUBLIC_ID,
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    await prisma.$disconnect();
  });

  const update = () =>
    request(app)
      .patch("/users/me/avatar")
      .set("Authorization", `Bearer ${accessToken}`);

  it("updates the avatar and removes the previous image", async () => {
    const response = await update().attach("avatar", PHOTO, "avatar.jpg");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ avatar: NEW_AVATAR });

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    expect(user?.avatar).toBe(NEW_AVATAR);
    expect(user?.avatarPublicId).toBe(NEW_PUBLIC_ID);

    expect(destroyMock).toHaveBeenCalledWith(OLD_PUBLIC_ID);
  });

  it("updates an avatar when there is no previous image", async () => {
    await prisma.user.update({
      where: { id: userId },
      data: {
        avatar: null,
        avatarPublicId: null,
      },
    });

    const response = await update().attach("avatar", PHOTO, "avatar.jpg");

    expect(response.status).toBe(200);
    expect(destroyMock).not.toHaveBeenCalled();
  });

  it("responds 400 when the avatar file is missing", async () => {
    const response = await update();

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: AVATAR_REQUIRED_MESSAGE,
    });
  });

  it("responds 400 when the file type is unsupported", async () => {
    const response = await update().attach(
      "avatar",
      Buffer.from("Invalid file"),
      "file.txt",
    );

    expect(response.status).toBe(400);
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("responds 400 when a fake JPEG is uploaded", async () => {
    const response = await update().attach(
      "avatar",
      Buffer.from("Not a real image"),
      "avatar.jpg",
    );

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: INVALID_AVATAR_MESSAGE,
    });

    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("responds 400 when the file is too large", async () => {
    const response = await update().attach(
      "avatar",
      Buffer.alloc(MAX_FILE_SIZE + 1),
      "avatar.jpg",
    );

    expect(response.status).toBe(400);
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("responds 401 without authentication", async () => {
    const response = await request(app)
      .patch("/users/me/avatar")
      .attach("avatar", PHOTO, "avatar.jpg");

    expect(response.status).toBe(401);
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("responds 404 when the user is not found during the update", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    vi.spyOn(prisma.user, "findUnique")
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(null);

    const response = await update().attach("avatar", PHOTO, "avatar.jpg");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: USER_NOT_FOUND_MESSAGE,
    });
  });

  it("responds 502 when Cloudinary upload fails", async () => {
    uploadMock.mockRejectedValueOnce(new Error("Cloudinary error"));

    const response = await update().attach("avatar", PHOTO, "avatar.jpg");

    expect(response.status).toBe(502);
    expect(destroyMock).not.toHaveBeenCalled();

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    expect(user?.avatar).toBe(OLD_AVATAR);
  });

  it("responds 500 and removes the new image when the database update fails", async () => {
    vi.spyOn(prisma.user, "update").mockRejectedValueOnce(
      new Error("Database error"),
    );

    const response = await update().attach("avatar", PHOTO, "avatar.jpg");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: "Internal server error",
    });

    expect(destroyMock).toHaveBeenCalledWith(NEW_PUBLIC_ID);
    expect(destroyMock).not.toHaveBeenCalledWith(OLD_PUBLIC_ID);
  });

  it("keeps the updated avatar when deleting the old image fails", async () => {
    destroyMock.mockRejectedValueOnce(new Error("Cloudinary deletion error"));

    const response = await update().attach("avatar", PHOTO, "avatar.jpg");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ avatar: NEW_AVATAR });

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    expect(user?.avatar).toBe(NEW_AVATAR);
    expect(user?.avatarPublicId).toBe(NEW_PUBLIC_ID);
  });
});
