import type { NextFunction, Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import authenticate from "../../../src/middleware/authenticate.ts";

const { verifyTokenMock, findUniqueMock } = vi.hoisted(() => ({
  verifyTokenMock: vi.fn(),
  findUniqueMock: vi.fn(),
}));

vi.mock("../../../src/utils/tokens.ts", () => ({
  verifyToken: verifyTokenMock,
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    user: {
      findUnique: findUniqueMock,
    },
  },
}));

const userId = "test-user-id";
const token = "valid-access-token";

const user = {
  id: userId,
  name: "Test User",
  email: "test@example.com",
};

function createMocks(authorization?: string) {
  const req = {
    id: "request-123",
    method: "GET",
    originalUrl: "/test",
    headers: authorization ? { authorization } : {},
  } as Request;

  const res = {} as Response;
  const next = vi.fn() as NextFunction;

  return { req, res, next };
}

describe("authenticate middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    verifyTokenMock.mockReturnValue({
      data: { sub: userId },
      error: null,
    });

    findUniqueMock.mockResolvedValue(user);
  });

  it("rejects requests without an authorization header", async () => {
    const { req, res, next } = createMocks();

    await expect(authenticate(req, res, next)).rejects.toMatchObject({
      statusCode: 401,
      message: "Missing authorization header",
    });

    expect(verifyTokenMock).not.toHaveBeenCalled();
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects authorization headers without the Bearer scheme", async () => {
    const { req, res, next } = createMocks("Basic some-token");

    await expect(authenticate(req, res, next)).rejects.toMatchObject({
      statusCode: 401,
      message: "Expected authorization header: Bearer <token>",
    });

    expect(verifyTokenMock).not.toHaveBeenCalled();
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects authorization headers without a token", async () => {
    const { req, res, next } = createMocks("Bearer");

    await expect(authenticate(req, res, next)).rejects.toMatchObject({
      statusCode: 401,
      message: "Expected authorization header: Bearer <token>",
    });

    expect(verifyTokenMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects invalid access tokens", async () => {
    verifyTokenMock.mockReturnValue({
      data: null,
      error: new Error("Invalid token"),
    });

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await expect(authenticate(req, res, next)).rejects.toMatchObject({
      statusCode: 401,
      message: "Invalid token",
    });

    expect(verifyTokenMock).toHaveBeenCalledWith(token, "access", {
      requestId: "request-123",
      method: "GET",
      url: "/test",
    });
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects requests when the authenticated user does not exist", async () => {
    findUniqueMock.mockResolvedValue(null);

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await expect(authenticate(req, res, next)).rejects.toMatchObject({
      statusCode: 401,
      message: "User not found",
    });

    expect(verifyTokenMock).toHaveBeenCalledWith(token, "access", {
      requestId: "request-123",
      method: "GET",
      url: "/test",
    });
    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { id: userId },
      omit: { password: true },
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("assigns the authenticated user to the request and calls next", async () => {
    const { req, res, next } = createMocks(`Bearer ${token}`);

    await authenticate(req, res, next);

    expect(verifyTokenMock).toHaveBeenCalledWith(token, "access", {
      requestId: "request-123",
      method: "GET",
      url: "/test",
    });
    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { id: userId },
      omit: { password: true },
    });
    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledOnce();
  });

  it("propagates database errors", async () => {
    const databaseError = new Error("Database connection failed");
    findUniqueMock.mockRejectedValue(databaseError);

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await expect(authenticate(req, res, next)).rejects.toThrow(databaseError);

    expect(next).not.toHaveBeenCalled();
  });
});
