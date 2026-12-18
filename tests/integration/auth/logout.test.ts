import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";
import { createTokens } from "../../../src/utils/tokens.ts";

const TEST_EMAIL = "logout.integration@example.com";

let userId: string;
let accessToken: string;

describe("POST /auth/logout", () => {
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

    const tokens = await createTokens(userId);
    accessToken = tokens.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: TEST_EMAIL },
    });

    await prisma.$disconnect();
  });

  describe("successful logout", () => {
    it("should delete the refresh token and clear the cookie", async () => {
      const response = await request(app)
        .post("/auth/logout")
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(204);
      expect(response.body).toEqual({});

      // Verify the refresh token was deleted.
      const savedRefreshToken = await prisma.refreshToken.findUnique({
        where: { userId },
      });

      expect(savedRefreshToken).toBeNull();

      // Verify the refresh token cookie was cleared.
      const cookies = response.headers["set-cookie"] ?? [];
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];

      const clearedCookie = cookieArray.find((cookie) =>
        cookie.startsWith("refreshToken="),
      );

      expect(clearedCookie).toBeDefined();
      expect(clearedCookie).toContain("Expires=");
    });

    it("should succeed when the user has no stored refresh token", async () => {
      await prisma.refreshToken.delete({
        where: { userId },
      });

      const response = await request(app)
        .post("/auth/logout")
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(204);

      const cookies = response.headers["set-cookie"] ?? [];
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];

      const clearedCookie = cookieArray.find((cookie) =>
        cookie.startsWith("refreshToken="),
      );

      expect(clearedCookie).toBeDefined();
      expect(clearedCookie).toContain("Expires=");
    });
  });

  describe("authentication errors", () => {
    it("should return 401 when the access token is missing", async () => {
      const response = await request(app).post("/auth/logout");

      expect(response.status).toBe(401);
      const cookies = response.headers["set-cookie"] ?? [];
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];
      expect(
        cookieArray.some(
          (cookie) =>
            cookie.startsWith("refreshToken=") && cookie.includes("Expires="),
        ),
      ).toBe(true);
    });

    it("should return 401 when the access token is invalid", async () => {
      const response = await request(app)
        .post("/auth/logout")
        .set("Authorization", "Bearer invalid-access-token");

      expect(response.status).toBe(401);
      const cookies = response.headers["set-cookie"] ?? [];
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];
      expect(
        cookieArray.some(
          (cookie) =>
            cookie.startsWith("refreshToken=") && cookie.includes("Expires="),
        ),
      ).toBe(true);
    });
  });
});
