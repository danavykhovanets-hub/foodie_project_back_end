import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AVATAR_PATH = path.resolve(__dirname, "../../fixtures/avatar.jpg");
const TEST_EMAIL = "register.integration@example.com";
const TEST_PASSWORD = "myPassword_12345";
const JWT_SECRET = process.env.JWT_SECRET!;

const { uploadToCloudinaryMock } = vi.hoisted(() => ({
  uploadToCloudinaryMock: vi.fn(),
}));

vi.mock("../../../src/services/cloudinary.ts", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../../../src/services/cloudinary.ts")
    >();

  return {
    ...actual,
    uploadToCloudinary: uploadToCloudinaryMock,
  };
});

describe("POST /auth/register", () => {
  beforeAll(async () => {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET must be defined for integration tests");
    }
  });

  beforeEach(async () => {
    vi.clearAllMocks();

    uploadToCloudinaryMock.mockResolvedValue({
      url: "https://res.cloudinary.com/test-account/image/upload/test-avatar.jpg",
      publicId: "foodies/test-avatars/test-avatar",
    });

    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    await prisma.$disconnect();
  });

  it("should register a new user successfully", async () => {
    const response = await request(app)
      .post("/auth/register")
      .field("name", "John Doe")
      .field("email", TEST_EMAIL)
      .field("password", TEST_PASSWORD)
      .attach("avatar", AVATAR_PATH);

    expect(response.status).toBe(201);

    expect(response.body).toHaveProperty("user");
    expect(response.body).toHaveProperty("accessToken");

    expect(response.body).toMatchObject({
      user: {
        id: expect.any(String),
        name: "John Doe",
        email: TEST_EMAIL,
        avatar: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
      accessToken: expect.any(String),
    });

    expect(response.body.user).not.toHaveProperty("password");
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(uploadToCloudinaryMock).toHaveBeenCalledOnce();
    expect(uploadToCloudinaryMock).toHaveBeenCalledWith(
      expect.any(String),
      "avatars",
    );
    expect(response.body.user.avatar).toBe(
      "https://res.cloudinary.com/test-account/image/upload/test-avatar.jpg",
    );

    // Verify that the user was actually saved.
    const savedUser = await prisma.user.findUnique({
      where: { email: TEST_EMAIL },
    });
    expect(savedUser).not.toBeNull();
    expect(savedUser!.name).toBe("John Doe");

    // Verify that the password was hashed.
    expect(savedUser!.password).not.toBe(TEST_PASSWORD);
    expect(await bcrypt.compare(TEST_PASSWORD, savedUser!.password)).toBe(true);

    // Verify that avatar image and public id were saved correctly

    expect(savedUser!.avatar).toBe(
      "https://res.cloudinary.com/test-account/image/upload/test-avatar.jpg",
    );
    expect(savedUser!.avatarPublicId).toBe("foodies/test-avatars/test-avatar");

    // Verify that a refresh token was saved.
    const savedRefreshToken = await prisma.refreshToken.findUnique({
      where: { userId: savedUser!.id },
    });
    expect(savedRefreshToken).not.toBeNull();

    // Verify the access token belongs to the newly registered user.
    const decodedToken = jwt.verify(
      response.body.accessToken,
      JWT_SECRET,
    ) as jwt.JwtPayload;
    expect(decodedToken.sub).toBe(savedUser!.id);
    expect(decodedToken.type).toBe("access");

    // Verify the refresh token cookie.
    const cookies = response.headers["set-cookie"] ?? [];
    const cookieArray = Array.isArray(cookies) ? cookies : [cookies];

    const refreshTokenCookie = cookieArray.find((cookie) =>
      cookie.startsWith("refreshToken="),
    );

    expect(refreshTokenCookie).toBeDefined();
    expect(refreshTokenCookie).toContain("HttpOnly");

    const refreshToken = refreshTokenCookie!.split(";")[0].split("=")[1];
    const decodedRefreshToken = jwt.verify(
      refreshToken,
      JWT_SECRET,
    ) as jwt.JwtPayload;
    expect(decodedRefreshToken.sub).toBe(savedUser!.id);
    expect(decodedRefreshToken.type).toBe("refresh");
  });

  it("registers without an avatar", async () => {
    const response = await request(app).post("/auth/register").send({
      name: "John Doe",
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });

    expect(response.status).toBe(201);
    expect(response.body.user.avatar).toBeNull();
    expect(uploadToCloudinaryMock).not.toHaveBeenCalled();
  });

  it("rejects a corrupt avatar before uploading or creating the user", async () => {
    const avatar = await readFile(AVATAR_PATH);
    const response = await request(app)
      .post("/auth/register")
      .field("name", "John Doe")
      .field("email", TEST_EMAIL)
      .field("password", TEST_PASSWORD)
      .attach("avatar", avatar.subarray(0, Math.floor(avatar.length / 2)), {
        filename: "avatar.jpg",
        contentType: "image/jpeg",
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid image data in "avatar"');
    expect(uploadToCloudinaryMock).not.toHaveBeenCalled();
    expect(await prisma.user.findUnique({ where: { email: TEST_EMAIL } })).toBeNull();
  });

  it("should return 400 when the request body is invalid", async () => {
    const response = await request(app).post("/auth/register").send({
      name: "Jo",
      email: "invalid-email",
      password: "123",
    });

    expect(response.status).toBe(400);

    // Validation should prevent the controller from creating a user.
    const savedUser = await prisma.user.findUnique({
      where: { email: TEST_EMAIL },
    });

    expect(savedUser).toBeNull();
  });

  it("should return 409 when the email is already registered", async () => {
    await prisma.user.create({
      data: {
        name: "Existing User",
        email: TEST_EMAIL,
        password: "some-existing-hash",
      },
    });

    const response = await request(app).post("/auth/register").send({
      name: "John Doe",
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });

    expect(response.status).toBe(409);

    // Ensure the existing user wasn't replaced or duplicated.
    const users = await prisma.user.findMany({
      where: { email: TEST_EMAIL },
    });

    expect(users).toHaveLength(1);
    expect(users[0].name).toBe("Existing User");
  });
});
