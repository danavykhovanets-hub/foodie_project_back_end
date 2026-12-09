import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UNAUTHORIZED_MESSAGE } from "../../../src/constants/auth.ts";
import { USER_NOT_FOUND_MESSAGE } from "../../../src/constants/users.ts";
import {
  getCurrentUser,
  getFollowers,
} from "../../../src/controllers/usersController.ts";
import * as usersService from "../../../src/services/usersService.ts";
import {
  showRequestInfoLog,
  showRequestWarningLog,
} from "../../../src/utils/loggers.ts";
import type {
  CurrentUser,
  UserPublicProfile,
} from "../../../src/validators/usersValidator.ts";

vi.mock("../../../src/services/usersService.ts", () => ({
  getCurrentUser: vi.fn(),
  getFollowers: vi.fn(),
}));

vi.mock("../../../src/utils/loggers.ts", () => ({
  showRequestInfoLog: vi.fn(),
  showRequestWarningLog: vi.fn(),
}));

const getCurrentUserMock = vi.mocked(usersService.getCurrentUser);
const getFollowersMock = vi.mocked(usersService.getFollowers);

const USER_ID = "64c8d958249fae54bae90bb9";

const currentUser: CurrentUser = {
  id: USER_ID,
  name: "John Doe",
  email: "john@example.com",
  avatar: null,
  recipesCount: 4,
  favoritesCount: 3,
  followersCount: 2,
  followingCount: 1,
};

const req = { user: { id: USER_ID } } as Request;
const res = { json: vi.fn() } as unknown as Response;

describe("Users controller: get current user", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("responds with the profile of the authenticated user and logs it as info", async () => {
    getCurrentUserMock.mockResolvedValue(currentUser);

    await getCurrentUser(req, res);

    expect(getCurrentUserMock).toHaveBeenCalledWith(USER_ID);
    expect(res.json).toHaveBeenCalledWith(currentUser);
    expect(showRequestInfoLog).toHaveBeenCalledWith(
      "Current user profile fetched",
      req,
      { userId: USER_ID },
    );
  });

  it("throws 401 and logs a warning when the request is not authenticated", async () => {
    const unauthenticatedReq = {} as Request;

    await expect(getCurrentUser(unauthenticatedReq, res)).rejects.toMatchObject(
      { status: 401, message: UNAUTHORIZED_MESSAGE },
    );
    expect(getCurrentUserMock).not.toHaveBeenCalled();
    expect(showRequestWarningLog).toHaveBeenCalledWith(
      "Unauthorized request to current user profile",
      unauthenticatedReq,
    );
  });

  it("throws 404 and logs a warning when the user does not exist", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    await expect(getCurrentUser(req, res)).rejects.toMatchObject({
      status: 404,
      message: USER_NOT_FOUND_MESSAGE,
    });
    expect(res.json).not.toHaveBeenCalled();
    expect(showRequestWarningLog).toHaveBeenCalledWith(
      "Current user not found",
      req,
      undefined,
      { userId: USER_ID },
    );
  });

  it("passes database errors on to the error handler", async () => {
    getCurrentUserMock.mockRejectedValue(new Error("db down"));

    await expect(getCurrentUser(req, res)).rejects.toThrow("db down");
    expect(res.json).not.toHaveBeenCalled();
  });
});

describe("Users controller: get followers", () => {
  const followers: UserPublicProfile[] = [
    {
      id: "64c8d958249fae54bae90bb8",
      name: "Jane Doe",
      avatar: "https://example.com/jane.jpg",
    },
    { id: "64c8d958249fae54bae90bb7", name: "Bob Smith", avatar: null },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("responds with the followers of the authenticated user and logs it as info", async () => {
    getFollowersMock.mockResolvedValue(followers);

    await getFollowers(req, res);

    expect(getFollowersMock).toHaveBeenCalledWith(USER_ID);
    expect(res.json).toHaveBeenCalledWith(followers);
    expect(showRequestInfoLog).toHaveBeenCalledWith(
      "Current user followers fetched",
      req,
      { userId: USER_ID, followersCount: followers.length },
    );
  });

  it("responds with an empty list when nobody follows the user", async () => {
    getFollowersMock.mockResolvedValue([]);

    await getFollowers(req, res);

    expect(res.json).toHaveBeenCalledWith([]);
  });

  it("throws 401 and logs a warning when the request is not authenticated", async () => {
    const unauthenticatedReq = {} as Request;

    await expect(getFollowers(unauthenticatedReq, res)).rejects.toMatchObject({
      status: 401,
      message: UNAUTHORIZED_MESSAGE,
    });
    expect(getFollowersMock).not.toHaveBeenCalled();
    expect(showRequestWarningLog).toHaveBeenCalledWith(
      "Unauthorized request to current user followers",
      unauthenticatedReq,
    );
  });

  it("passes database errors on to the error handler", async () => {
    getFollowersMock.mockRejectedValue(new Error("db down"));

    await expect(getFollowers(req, res)).rejects.toThrow("db down");
    expect(res.json).not.toHaveBeenCalled();
  });
});
