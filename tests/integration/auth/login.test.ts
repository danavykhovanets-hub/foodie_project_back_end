import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";

const TEST_EMAIL = "login.integration@example.com";
const TEST_PASSWORD = "myPassword_12345";
const JWT_SECRET = process.env.JWT_SECRET!;

describe("POST /auth/login", () => {
  beforeAll(async () => {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET must be defined for integration tests");
    }
  });

  beforeEach(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);

    await prisma.user.create({
      data: {
        name: "John Doe",
        email: TEST_EMAIL,
        password: hashedPassword,
      },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    await prisma.$disconnect();
  });

  describe("successful login", () => {
    it("should log in an existing user successfully", async () => {
      const response = await request(app).post("/auth/login").send({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        user: {
          id: expect.any(String),
          name: "John Doe",
          email: TEST_EMAIL,
          avatar: null,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
        accessToken: expect.any(String),
      });
      expect(response.body.user).not.toHaveProperty("password");

      // Verify the access token belongs to the logged-in user.
      const savedUser = await prisma.user.findUnique({
        where: { email: TEST_EMAIL },
      });
      expect(savedUser).not.toBeNull();

      const decodedToken = jwt.verify(
        response.body.accessToken,
        JWT_SECRET,
      ) as jwt.JwtPayload;
      expect(decodedToken.sub).toBe(savedUser!.id);

      // Verify that a refresh token was saved.
      const savedRefreshToken = await prisma.refreshToken.findUnique({
        where: { userId: savedUser!.id },
      });
      expect(savedRefreshToken).not.toBeNull();

      // Verify the refresh token cookie.
      const cookies = response.headers["set-cookie"] ?? [];
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];

      const refreshTokenCookie = cookieArray.find((cookie) =>
        cookie.startsWith("refreshToken="),
      );

      expect(refreshTokenCookie).toBeDefined();
      expect(refreshTokenCookie).toContain("HttpOnly");
    });
  });

  describe("authentication errors", () => {
    it("should return 401 when the email does not exist", async () => {
      const response = await request(app).post("/auth/login").send({
        email: "nonexistent@example.com",
        password: TEST_PASSWORD,
      });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: "Invalid credentials.",
      });
    });

    it("should return 401 when the password is incorrect", async () => {
      const response = await request(app).post("/auth/login").send({
        email: TEST_EMAIL,
        password: "wrongPassword_123",
      });

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: "Invalid credentials.",
      });
    });
  });

  describe("request validation", () => {
    it("should return 400 when the request body is invalid", async () => {
      const response = await request(app).post("/auth/login").send({
        email: "invalid-email",
        password: "123",
      });
      expect(response.status).toBe(400);
    });

    it("should return 400 when required fields are missing", async () => {
      const response = await request(app).post("/auth/login").send({
        email: TEST_EMAIL,
      });

      expect(response.status).toBe(400);
    });

    it("should return 400 when additional properties are provided", async () => {
      const response = await request(app).post("/auth/login").send({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
        name: "John Doe",
      });

      expect(response.status).toBe(400);
    });
  });
});
