import type { Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock Prisma
const { upsertMock } = vi.hoisted(() => ({
  upsertMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    refreshToken: {
      upsert: upsertMock,
    },
  },
}));

const JWT_SECRET = "test-secret-key";

describe("Token utilities", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    vi.stubEnv("NODE_ENV", "test");
    upsertMock.mockResolvedValue({});
  });

  describe("createTokens", () => {
    it("should generate valid access and refresh tokens", async () => {
      // Dynamic import is used to read JWT_SECRET when createTokens() is called, not when the module is imported.
      const { createTokens } = await import("../../../src/utils/tokens.ts");
      const userId = "test-user-id";
      const result = await createTokens(userId);

      expect(result).toHaveProperty("accessToken");
      expect(result).toHaveProperty("refreshToken");

      const accessPayload = jwt.verify(
        result.accessToken,
        JWT_SECRET,
      ) as JwtPayload;

      const refreshPayload = jwt.verify(
        result.refreshToken,
        JWT_SECRET,
      ) as JwtPayload;

      expect(accessPayload.sub).toBe(userId);
      expect(accessPayload.type).toBe("access");
      expect(refreshPayload.sub).toBe(userId);
      expect(refreshPayload.type).toBe("refresh");
    });

    it("should set the correct expiration times", async () => {
      const { createTokens, ACCESS_TOKEN_LIFETIME, REFRESH_TOKEN_LIFETIME } =
        await import("../../../src/utils/tokens.ts");

      const { accessToken, refreshToken } = await createTokens("test-user-id");
      const accessPayload = jwt.verify(accessToken, JWT_SECRET) as JwtPayload;
      const refreshPayload = jwt.verify(refreshToken, JWT_SECRET) as JwtPayload;

      expect(accessPayload.exp! - accessPayload.iat!).toBe(
        ACCESS_TOKEN_LIFETIME / 1000,
      );
      expect(refreshPayload.exp! - refreshPayload.iat!).toBe(
        REFRESH_TOKEN_LIFETIME / 1000,
      );
    });

    it("should save the refresh token in the database", async () => {
      const { createTokens } = await import("../../../src/utils/tokens.ts");

      const userId = "test-user-id";
      const { refreshToken } = await createTokens(userId);

      expect(upsertMock).toHaveBeenCalledOnce();
      expect(upsertMock).toHaveBeenCalledWith({
        where: {
          userId,
        },
        create: {
          userId,
          token: refreshToken,
        },
        update: {
          token: refreshToken,
        },
      });
    });

    it("should propagate database errors", async () => {
      const { createTokens } = await import("../../../src/utils/tokens.ts");

      const databaseError = new Error("Database connection failed");
      upsertMock.mockRejectedValueOnce(databaseError);

      await expect(createTokens("test-user-id")).rejects.toThrow(
        "Database connection failed",
      );
    });
  });

  describe("setRefreshTokenCookie", () => {
    it("should set the refresh token cookie with correct options", async () => {
      const { setRefreshTokenCookie, REFRESH_TOKEN_LIFETIME } =
        await import("../../../src/utils/tokens.ts");

      const cookieMock = vi.fn();
      const res = {
        cookie: cookieMock,
      } as unknown as Response;

      const refreshToken = "test-refresh-token";
      setRefreshTokenCookie(res, refreshToken);

      expect(cookieMock).toHaveBeenCalledOnce();
      expect(cookieMock).toHaveBeenCalledWith("refreshToken", refreshToken, {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: REFRESH_TOKEN_LIFETIME,
      });
    });

    it("should set secure cookie in production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      const { setRefreshTokenCookie } =
        await import("../../../src/utils/tokens.ts");

      const cookieMock = vi.fn();
      const res = {
        cookie: cookieMock,
      } as unknown as Response;

      setRefreshTokenCookie(res, "test-refresh-token");

      expect(cookieMock).toHaveBeenCalledWith(
        "refreshToken",
        "test-refresh-token",
        expect.objectContaining({
          secure: true,
          httpOnly: true,
        }),
      );
    });
  });

  describe("JWT configuration", () => {
    it("should throw an error when JWT_SECRET is missing", async () => {
      vi.stubEnv("JWT_SECRET", "");

      await expect(import("../../../src/utils/tokens.ts")).rejects.toThrow(
        "JWT_SECRET is not defined",
      );
    });
  });
});
