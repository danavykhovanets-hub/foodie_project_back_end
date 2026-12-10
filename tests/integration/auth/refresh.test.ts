import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";
import { createTokens } from "../../../src/utils/tokens.ts";

const TEST_EMAIL = "refresh.integration@example.com";
const JWT_SECRET = process.env.JWT_SECRET!;

let userId: string;

describe("POST /auth/refresh", () => {
  beforeAll(async () => {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET must be defined for integration tests");
    }
  });

  beforeEach(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    const user = await prisma.user.create({
      data: {
        name: "John Doe",
        email: TEST_EMAIL,
        password: "hashedPassword",
      },
    });

    userId = user.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    await prisma.$disconnect();
  });

  describe("successful token refresh", () => {
    it("should issue new access and refresh tokens", async () => {
      const initialTokens = await createTokens(userId);

      const response = await request(app)
        .post("/auth/refresh")
        .set("Cookie", `refreshToken=${initialTokens.refreshToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        accessToken: expect.any(String),
      });

      // Verify the new access token belongs to the user.
      const decodedToken = jwt.verify(
        response.body.accessToken,
        JWT_SECRET,
      ) as jwt.JwtPayload;

      expect(decodedToken.sub).toBe(userId);
      expect(decodedToken.type).toBe("access");

      // Verify the refresh token cookie was replaced.
      const cookies = response.headers["set-cookie"] ?? [];
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];

      const refreshTokenCookie = cookieArray.find((cookie) =>
        cookie.startsWith("refreshToken="),
      );

      expect(refreshTokenCookie).toBeDefined();
      expect(refreshTokenCookie).toContain("HttpOnly");

      const newRefreshToken = refreshTokenCookie!.split(";")[0].split("=")[1];

      expect(newRefreshToken).not.toBe(initialTokens.refreshToken);

      // Verify the new refresh token was persisted.
      const savedRefreshToken = await prisma.refreshToken.findUnique({
        where: { userId },
      });

      expect(savedRefreshToken).not.toBeNull();
      expect(savedRefreshToken!.token).toBe(newRefreshToken);

      const decodedRefreshToken = jwt.verify(
        newRefreshToken,
        JWT_SECRET,
      ) as jwt.JwtPayload;

      expect(decodedRefreshToken.sub).toBe(userId);
      expect(decodedRefreshToken.type).toBe("refresh");
      expect(decodedRefreshToken.jti).toEqual(expect.any(String));
    });

    it("should reject reuse of the previous refresh token", async () => {
      const initialTokens = await createTokens(userId);

      // First refresh: rotate the token.
      const firstResponse = await request(app)
        .post("/auth/refresh")
        .set("Cookie", `refreshToken=${initialTokens.refreshToken}`);

      expect(firstResponse.status).toBe(200);

      // Second refresh: attempt to reuse the old token.
      const secondResponse = await request(app)
        .post("/auth/refresh")
        .set("Cookie", `refreshToken=${initialTokens.refreshToken}`);

      expect(secondResponse.status).toBe(401);
      expect(secondResponse.body).toEqual({
        error: "Refresh token is not valid",
      });

      // The currently stored token must remain unchanged.
      const savedRefreshToken = await prisma.refreshToken.findUnique({
        where: { userId },
      });

      expect(savedRefreshToken).not.toBeNull();
      expect(savedRefreshToken!.token).not.toBe(initialTokens.refreshToken);
    });
  });

  describe("authentication errors", () => {
    it("should return 401 when the refresh cookie is missing", async () => {
      const response = await request(app).post("/auth/refresh");

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: "Refresh token is not provided",
      });
    });

    it("should return 401 and clear the cookie when the refresh token is invalid", async () => {
      const response = await request(app)
        .post("/auth/refresh")
        .set("Cookie", "refreshToken=invalid-refresh-token");

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: "Refresh token is not valid",
      });

      const cookies = response.headers["set-cookie"] ?? [];
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];

      const clearedCookie = cookieArray.find((cookie) =>
        cookie.startsWith("refreshToken="),
      );

      expect(clearedCookie).toBeDefined();
      expect(clearedCookie).toContain("Expires=");
    });

    it("should return 401 when the refresh token is not stored in the database", async () => {
      const tokens = await createTokens(userId);

      // Remove the stored refresh token while keeping the user.
      await prisma.refreshToken.delete({
        where: { userId },
      });

      const response = await request(app)
        .post("/auth/refresh")
        .set("Cookie", `refreshToken=${tokens.refreshToken}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: "Refresh token is not valid",
      });
    });
  });
});
