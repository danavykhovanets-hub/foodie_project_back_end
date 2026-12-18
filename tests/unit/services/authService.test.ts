import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  registerUser,
  loginUser,
  refreshUserTokens,
  logoutUser,
} from "../../../src/services/authServices.ts";

const {
  findUniqueMock,
  createMock,
  hashMock,
  uploadMock,
  deleteMock,
  infoLogMock,
  warningLogMock,
  compareMock,
  verifyTokenMock,
  createTokensMock,
  deleteManyMock,
  upsertMock,
  refreshTokenFindUniqueMock,
} = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
  createMock: vi.fn(),
  hashMock: vi.fn(),
  uploadMock: vi.fn(),
  deleteMock: vi.fn(),
  infoLogMock: vi.fn(),
  warningLogMock: vi.fn(),
  compareMock: vi.fn(),
  verifyTokenMock: vi.fn(),
  createTokensMock: vi.fn(),
  upsertMock: vi.fn(),
  deleteManyMock: vi.fn(),
  refreshTokenFindUniqueMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    user: {
      findUnique: findUniqueMock,
      create: createMock,
    },
    refreshToken: {
      upsert: upsertMock,
      findUnique: refreshTokenFindUniqueMock,
      deleteMany: deleteManyMock,
    },
  },
}));

vi.mock("bcrypt", () => ({
  default: {
    hash: hashMock,
    compare: compareMock,
  },
}));

vi.mock("../../../src/services/cloudinary.ts", () => ({
  uploadToCloudinary: uploadMock,
  deleteFromCloudinary: deleteMock,
}));

vi.mock("../../../src/utils/loggers.ts", () => ({
  showRequestInfoLog: infoLogMock,
  showRequestWarningLog: warningLogMock,
}));

vi.mock("../../../src/utils/tokens.ts", () => ({
  verifyToken: verifyTokenMock,
  createTokens: createTokensMock,
}));

const TEST_USER = {
  id: "user-123",
  name: "John Doe",
  email: "john@example.com",
  password: "hashedPassword",
  avatar: null,
  avatarPublicId: null,
};

const TEST_AVATAR = {
  url: "https://res.cloudinary.com/test/avatar.jpg",
  publicId: "foodies/avatars/avatar",
};

const REQUEST_METADATA = {
  requestId: "request-123",
  method: "POST",
  url: "/auth/register",
};

const VALID_INPUT = {
  name: "John Doe",
  email: "john@example.com",
  password: "myPassword_12345",
  requestMetadata: REQUEST_METADATA,
};

const LOGIN_REQUEST_METADATA = {
  requestId: "request-456",
  method: "POST",
  url: "/auth/login",
};

const VALID_LOGIN_INPUT = {
  email: TEST_USER.email,
  password: "myPassword_12345",
  requestMetadata: LOGIN_REQUEST_METADATA,
};

const EXPECTED_LOGIN_USER = {
  id: TEST_USER.id,
  name: TEST_USER.name,
  email: TEST_USER.email,
  avatar: TEST_USER.avatar,
};

const REFRESH_REQUEST_METADATA = {
  requestId: "request-789",
  method: "POST",
  url: "/auth/refresh",
};

const VALID_REFRESH_INPUT = {
  refreshToken: "valid-refresh-token",
  requestMetadata: REFRESH_REQUEST_METADATA,
};

const NEW_TOKENS = {
  accessToken: "new-access-token",
  refreshToken: "new-refresh-token",
};

describe("registerUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    findUniqueMock.mockResolvedValue(null);
    hashMock.mockResolvedValue("hashedPassword");
    uploadMock.mockResolvedValue(TEST_AVATAR);
    deleteMock.mockResolvedValue(undefined);
    createMock.mockResolvedValue(TEST_USER);
  });

  describe("successful registration", () => {
    it("should register a user without an avatar", async () => {
      const result = await registerUser(VALID_INPUT);

      expect(result).toEqual(TEST_USER);
      expect(findUniqueMock).toHaveBeenCalledWith({
        where: { email: VALID_INPUT.email },
      });

      expect(hashMock).toHaveBeenCalledWith(VALID_INPUT.password, 10);
      expect(uploadMock).not.toHaveBeenCalled();
      expect(createMock).toHaveBeenCalledWith({
        data: {
          name: VALID_INPUT.name,
          email: VALID_INPUT.email,
          password: "hashedPassword",
          avatar: null,
          avatarPublicId: null,
        },
        omit: {
          password: true,
          avatarPublicId: true,
        },
      });

      expect(deleteMock).not.toHaveBeenCalled();
    });

    it("should register a user with an avatar", async () => {
      const input = {
        ...VALID_INPUT,
        avatarFilePath: "/tmp/avatar.jpg",
      };

      await registerUser(input);

      expect(uploadMock).toHaveBeenCalledOnce();
      expect(uploadMock).toHaveBeenCalledWith(input.avatarFilePath, "avatars");

      expect(createMock).toHaveBeenCalledWith({
        data: {
          name: input.name,
          email: input.email,
          password: "hashedPassword",
          avatar: TEST_AVATAR.url,
          avatarPublicId: TEST_AVATAR.publicId,
        },
        omit: {
          password: true,
          avatarPublicId: true,
        },
      });

      expect(deleteMock).not.toHaveBeenCalled();
    });
  });

  describe("email validation", () => {
    it("should throw 409 when the email is already registered", async () => {
      findUniqueMock.mockResolvedValue(TEST_USER);

      await expect(registerUser(VALID_INPUT)).rejects.toMatchObject({
        status: 409,
        message: "Email already taken.",
      });

      expect(warningLogMock).toHaveBeenCalledWith(
        "Registration failed: email already taken",
        undefined,
        undefined,
        REQUEST_METADATA,
      );

      expect(hashMock).not.toHaveBeenCalled();
      expect(uploadMock).not.toHaveBeenCalled();
      expect(createMock).not.toHaveBeenCalled();
    });
  });

  describe("Cloudinary cleanup", () => {
    it("should delete the uploaded avatar if database creation fails", async () => {
      const databaseError = new Error("Database error");
      createMock.mockRejectedValue(databaseError);

      const input = {
        ...VALID_INPUT,
        avatarFilePath: "/tmp/avatar.jpg",
      };

      await expect(registerUser(input)).rejects.toBe(databaseError);
      expect(uploadMock).toHaveBeenCalledOnce();

      expect(deleteMock).toHaveBeenCalledOnce();
      expect(deleteMock).toHaveBeenCalledWith(TEST_AVATAR.publicId);
    });

    it("should not attempt avatar cleanup if database creation fails without an avatar", async () => {
      const databaseError = new Error("Database error");
      createMock.mockRejectedValue(databaseError);

      await expect(registerUser(VALID_INPUT)).rejects.toBe(databaseError);
      expect(deleteMock).not.toHaveBeenCalled();
    });

    it("should not attempt avatar cleanup if Cloudinary upload fails", async () => {
      const uploadError = new Error("Cloudinary upload failed");
      uploadMock.mockRejectedValue(uploadError);

      const input = {
        ...VALID_INPUT,
        avatarFilePath: "/tmp/avatar.jpg",
      };

      await expect(registerUser(input)).rejects.toBe(uploadError);

      expect(createMock).not.toHaveBeenCalled();
      expect(deleteMock).not.toHaveBeenCalled();
    });
  });
});

describe("loginUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    findUniqueMock.mockResolvedValue(TEST_USER);
    compareMock.mockResolvedValue(true);
  });

  describe("successful login", () => {
    it("should return user data without password and avatarPublicId", async () => {
      const result = await loginUser(VALID_LOGIN_INPUT);
      expect(result).toEqual(EXPECTED_LOGIN_USER);

      expect(findUniqueMock).toHaveBeenCalledWith({
        where: { email: VALID_LOGIN_INPUT.email },
      });
      expect(compareMock).toHaveBeenCalledWith(
        VALID_LOGIN_INPUT.password,
        TEST_USER.password,
      );

      expect(warningLogMock).not.toHaveBeenCalled();
    });
  });

  describe("authentication failure", () => {
    it("should throw 401 when the user does not exist", async () => {
      findUniqueMock.mockResolvedValue(null);

      await expect(loginUser(VALID_LOGIN_INPUT)).rejects.toMatchObject({
        status: 401,
        message: "Invalid credentials.",
      });

      expect(warningLogMock).toHaveBeenCalledWith(
        "Login failed: invalid credentials",
        undefined,
        undefined,
        LOGIN_REQUEST_METADATA,
      );

      expect(compareMock).not.toHaveBeenCalled();
    });

    it("should throw 401 when the password is incorrect", async () => {
      compareMock.mockResolvedValue(false);

      await expect(loginUser(VALID_LOGIN_INPUT)).rejects.toMatchObject({
        status: 401,
        message: "Invalid credentials.",
      });

      expect(findUniqueMock).toHaveBeenCalledWith({
        where: { email: VALID_LOGIN_INPUT.email },
      });

      expect(compareMock).toHaveBeenCalledWith(
        VALID_LOGIN_INPUT.password,
        TEST_USER.password,
      );

      expect(warningLogMock).toHaveBeenCalledWith(
        "Login failed: invalid credentials",
        undefined,
        undefined,
        LOGIN_REQUEST_METADATA,
      );
    });
  });
});

describe("refreshUserTokens", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    verifyTokenMock.mockReturnValue({
      data: { sub: TEST_USER.id, type: "refresh" },
      error: null,
    });

    refreshTokenFindUniqueMock.mockResolvedValue({
      token: VALID_REFRESH_INPUT.refreshToken,
    });

    findUniqueMock.mockResolvedValue(TEST_USER);
    createTokensMock.mockResolvedValue(NEW_TOKENS);
    deleteManyMock.mockResolvedValue({ count: 1 });
  });

  describe("successful token refresh", () => {
    it("should return new access and refresh tokens", async () => {
      const result = await refreshUserTokens(VALID_REFRESH_INPUT);

      expect(result).toEqual(NEW_TOKENS);
      expect(verifyTokenMock).toHaveBeenCalledWith(
        VALID_REFRESH_INPUT.refreshToken,
        "refresh",
        REFRESH_REQUEST_METADATA,
      );
      expect(findUniqueMock).toHaveBeenCalledWith({
        where: { id: TEST_USER.id },
      });
      expect(createTokensMock).toHaveBeenCalledWith(
        TEST_USER.id,
        REFRESH_REQUEST_METADATA,
      );
      expect(deleteManyMock).not.toHaveBeenCalled();
      expect(warningLogMock).not.toHaveBeenCalled();
    });
  });

  describe("invalid refresh token", () => {
    it("should delete the invalid token and throw 401", async () => {
      verifyTokenMock.mockReturnValue({
        data: null,
        error: new Error("Invalid token"),
      });

      await expect(
        refreshUserTokens(VALID_REFRESH_INPUT),
      ).rejects.toMatchObject({
        status: 401,
        message: "Refresh token is not valid",
      });

      expect(deleteManyMock).toHaveBeenCalledWith({
        where: {
          token: VALID_REFRESH_INPUT.refreshToken,
        },
      });
      expect(findUniqueMock).not.toHaveBeenCalled();
      expect(createTokensMock).not.toHaveBeenCalled();
    });

    it("should delete the token when verification returns no data", async () => {
      verifyTokenMock.mockReturnValue({
        data: null,
        error: null,
      });

      await expect(
        refreshUserTokens(VALID_REFRESH_INPUT),
      ).rejects.toMatchObject({
        status: 401,
        message: "Refresh token is not valid",
      });

      expect(deleteManyMock).toHaveBeenCalledWith({
        where: {
          token: VALID_REFRESH_INPUT.refreshToken,
        },
      });
      expect(findUniqueMock).not.toHaveBeenCalled();
      expect(createTokensMock).not.toHaveBeenCalled();
    });
  });

  describe("user validation", () => {
    it("should throw 401 when the user does not exist", async () => {
      findUniqueMock.mockResolvedValue(null);

      await expect(
        refreshUserTokens(VALID_REFRESH_INPUT),
      ).rejects.toMatchObject({
        status: 401,
        message: "User not found.",
      });

      expect(warningLogMock).toHaveBeenCalledWith(
        "Refresh failed: user not found",
        undefined,
        undefined,
        { ...REFRESH_REQUEST_METADATA, userId: TEST_USER.id },
      );

      expect(createTokensMock).not.toHaveBeenCalled();
    });
  });
});

describe("logoutUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deleteManyMock.mockResolvedValue({ count: 1 });
  });

  describe("successful logout", () => {
    it("should delete the user's refresh token", async () => {
      await logoutUser(TEST_USER.id);

      expect(deleteManyMock).toHaveBeenCalledOnce();
      expect(deleteManyMock).toHaveBeenCalledWith({
        where: {
          userId: TEST_USER.id,
        },
      });
    });

    it("should not throw when the user has no refresh token", async () => {
      deleteManyMock.mockResolvedValue({ count: 0 });

      await expect(logoutUser(TEST_USER.id)).resolves.toBeUndefined();

      expect(deleteManyMock).toHaveBeenCalledWith({
        where: {
          userId: TEST_USER.id,
        },
      });
    });
  });

  describe("database errors", () => {
    it("should propagate database errors", async () => {
      const databaseError = new Error("Database connection failed");
      deleteManyMock.mockRejectedValue(databaseError);

      await expect(logoutUser(TEST_USER.id)).rejects.toBe(databaseError);

      expect(deleteManyMock).toHaveBeenCalledWith({
        where: {
          userId: TEST_USER.id,
        },
      });
    });
  });
});
