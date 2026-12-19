import type { Response } from "express";
import { randomUUID } from "node:crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock Prisma
const { upsertMock, infoLogMock, warningLogMock } = vi.hoisted(() => ({
  upsertMock: vi.fn(),
  infoLogMock: vi.fn(),
  warningLogMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    refreshToken: {
      upsert: upsertMock,
    },
  },
}));

vi.mock("../../../src/utils/loggers.ts", () => ({
  showRequestInfoLog: infoLogMock,
  showRequestWarningLog: warningLogMock,
}));

const JWT_SECRET = "test-secret-key";

type TokenUtils = typeof import("../../../src/utils/tokens.ts");

let tokenUtils: TokenUtils | undefined;
let loadedNodeEnv: string | undefined;

const loadTokenUtils = async (): Promise<TokenUtils> => {
  const nodeEnv = process.env.NODE_ENV;

  if (!tokenUtils || loadedNodeEnv !== nodeEnv) {
    vi.resetModules();

    tokenUtils = await import("../../../src/utils/tokens.ts");
    loadedNodeEnv = nodeEnv;
  }

  return tokenUtils;
};

describe("Token utilities", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    vi.stubEnv("NODE_ENV", "test");

    upsertMock.mockResolvedValue({});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("createTokens", () => {
    it("should include request context in the creation log", async () => {
      const { createTokens } = await loadTokenUtils();
      const context = {
        requestId: "request-123",
        method: "POST",
        url: "/auth/register",
      };

      await createTokens("test-user-id", context);

      expect(infoLogMock).toHaveBeenCalledWith(
        "AccessToken and refreshToken created successfully.",
        undefined,
        context,
      );
    });

    it("should generate valid access and refresh tokens", async () => {
      const { createTokens } = await loadTokenUtils();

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
      expect(refreshPayload.jti).toEqual(expect.any(String));
    });

    it("should set the correct expiration times", async () => {
      const { createTokens, ACCESS_TOKEN_LIFETIME, REFRESH_TOKEN_LIFETIME } =
        await loadTokenUtils();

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
      const { createTokens } = await loadTokenUtils();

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
      const { createTokens } = await loadTokenUtils();

      const databaseError = new Error("Database connection failed");

      upsertMock.mockRejectedValueOnce(databaseError);

      await expect(createTokens("test-user-id")).rejects.toThrow(
        "Database connection failed",
      );
    });
  });

  describe("verifyToken", () => {
    it("should return the payload for a valid refresh token", async () => {
      const { verifyToken } = await loadTokenUtils();

      const userId = "test-user-id";
      const jti = randomUUID();

      const token = jwt.sign({ sub: userId, type: "refresh", jti }, JWT_SECRET);

      const result = verifyToken(token);

      expect(result).toEqual({
        data: expect.objectContaining({
          sub: userId,
          type: "refresh",
          jti,
        }),
        error: null,
      });
    });

    it("should verify a token with a specified type", async () => {
      const { verifyToken } = await loadTokenUtils();

      const token = jwt.sign(
        {
          sub: "test-user-id",
          type: "access",
          jti: randomUUID(),
        },
        JWT_SECRET,
      );

      const result = verifyToken(token, "access");

      expect(result.data).toMatchObject({
        sub: "test-user-id",
        type: "access",
      });

      expect(result.error).toBeNull();
    });

    it("should return an error for an invalid JWT", async () => {
      const { verifyToken } = await loadTokenUtils();

      const result = verifyToken("invalid-token");

      expect(result.data).toBeNull();
      expect(result.error).toBeInstanceOf(Error);
    });

    it("should return an error for a token signed with a different secret", async () => {
      const { verifyToken } = await loadTokenUtils();

      const token = jwt.sign(
        { sub: "test-user-id", type: "refresh" },
        "different-secret",
      );

      const result = verifyToken(token);

      expect(result.data).toBeNull();
      expect(result.error).toBeInstanceOf(Error);
    });

    it("should reject a string payload", async () => {
      const { verifyToken } = await loadTokenUtils();

      const token = jwt.sign("invalid-payload", JWT_SECRET);
      const result = verifyToken(token);

      expect(result.data).toBeNull();
      expect(result.error).toMatchObject({
        message: "Invalid token",
      });
    });

    it("should reject a payload without sub", async () => {
      const { verifyToken } = await loadTokenUtils();

      const token = jwt.sign({ type: "refresh" }, JWT_SECRET);
      const context = {
        requestId: "request-123",
        method: "POST",
        url: "/auth/refresh",
      };
      const result = verifyToken(token, "refresh", context);

      expect(result.data).toBeNull();
      expect(result.error).toMatchObject({
        message: "Invalid token",
      });
      expect(warningLogMock).toHaveBeenCalledWith(
        "Token payload must contain sub",
        undefined,
        undefined,
        context,
      );
    });

    it("should reject a payload without type", async () => {
      const { verifyToken } = await loadTokenUtils();

      const token = jwt.sign({ sub: "test-user-id" }, JWT_SECRET);
      const result = verifyToken(token);

      expect(result.data).toBeNull();
      expect(result.error).toMatchObject({
        message: "Invalid token",
      });
    });

    it("should reject a token with an unexpected type", async () => {
      const { verifyToken } = await loadTokenUtils();

      const token = jwt.sign(
        { sub: "test-user-id", type: "access" },
        JWT_SECRET,
      );

      const result = verifyToken(token);

      expect(result.data).toBeNull();
      expect(result.error).toMatchObject({
        message: "Invalid token",
      });
    });

    it("should reject a payload with an empty sub", async () => {
      const { verifyToken } = await loadTokenUtils();

      const token = jwt.sign({ sub: "", type: "refresh" }, JWT_SECRET);

      const result = verifyToken(token);

      expect(result.data).toBeNull();
      expect(result.error).toMatchObject({
        message: "Invalid token",
      });
    });
  });

  describe("setRefreshTokenCookie", () => {
    it("should set the refresh token cookie with correct options", async () => {
      const { setRefreshTokenCookie, REFRESH_TOKEN_LIFETIME } =
        await loadTokenUtils();

      const cookieMock = vi.fn();
      const res = {
        cookie: cookieMock,
      } as unknown as Response;

      const refreshToken = "test-refresh-token";

      const context = {
        requestId: "request-123",
        method: "POST",
        url: "/auth/login",
      };

      setRefreshTokenCookie(res, refreshToken, context);

      expect(cookieMock).toHaveBeenCalledOnce();
      expect(cookieMock).toHaveBeenCalledWith("refreshToken", refreshToken, {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        maxAge: REFRESH_TOKEN_LIFETIME,
      });
      expect(infoLogMock).toHaveBeenCalledWith(
        "Refresh cookie updated.",
        undefined,
        context,
      );
    });

    it("should set secure cookie in production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      const { setRefreshTokenCookie } = await loadTokenUtils();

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
          sameSite: "none",
        }),
      );
    });
  });

  describe("clearRefreshTokenCookie", () => {
    it("should clear the refresh token cookie with correct options", async () => {
      const { clearRefreshTokenCookie } = await loadTokenUtils();

      const clearCookieMock = vi.fn();
      const res = {
        clearCookie: clearCookieMock,
      } as unknown as Response;

      const context = {
        requestId: "request-123",
        method: "POST",
        url: "/auth/logout",
      };

      clearRefreshTokenCookie(res, context);

      expect(clearCookieMock).toHaveBeenCalledOnce();
      expect(clearCookieMock).toHaveBeenCalledWith("refreshToken", {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
      });
      expect(infoLogMock).toHaveBeenCalledWith(
        "Refresh cookie removed.",
        undefined,
        context,
      );
    });

    it("should use secure cookie options in production", async () => {
      vi.stubEnv("NODE_ENV", "production");

      const { clearRefreshTokenCookie } = await loadTokenUtils();

      const clearCookieMock = vi.fn();
      const res = {
        clearCookie: clearCookieMock,
      } as unknown as Response;

      clearRefreshTokenCookie(res);

      expect(clearCookieMock).toHaveBeenCalledWith(
        "refreshToken",
        expect.objectContaining({
          httpOnly: true,
          secure: true,
          sameSite: "none",
        }),
      );
    });
  });

  describe("JWT configuration", () => {
    it("should throw an error when JWT_SECRET is missing", async () => {
      vi.stubEnv("JWT_SECRET", "");

      vi.resetModules();
      tokenUtils = undefined;
      loadedNodeEnv = undefined;

      await expect(import("../../../src/utils/tokens.ts")).rejects.toThrow(
        "JWT_SECRET is not defined",
      );
    });
  });
});
