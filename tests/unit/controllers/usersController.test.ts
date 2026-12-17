import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UNAUTHORIZED_MESSAGE } from "../../../src/constants/auth.ts";
import { USER_NOT_FOUND_MESSAGE } from "../../../src/constants/users.ts";
import {
  getCurrentUser,
  getFollowers,
  getFollowing,
  getUserById,
} from "../../../src/controllers/usersController.ts";
import * as usersService from "../../../src/services/usersService.ts";
import {
  showRequestInfoLog,
  showRequestWarningLog,
} from "../../../src/utils/loggers.ts";
import type {
  CurrentUser,
  UserDetails,
  UserPublicProfile,
} from "../../../src/validators/usersValidator.ts";

vi.mock("../../../src/services/usersService.ts", () => ({
  getCurrentUser: vi.fn(),
  getFollowers: vi.fn(),
  getFollowing: vi.fn(),
  getUserById: vi.fn(),
}));

vi.mock("../../../src/utils/loggers.ts", () => ({
  showRequestInfoLog: vi.fn(),
  showRequestWarningLog: vi.fn(),
}));

const getCurrentUserMock = vi.mocked(usersService.getCurrentUser);
const getFollowersMock = vi.mocked(usersService.getFollowers);
const getFollowingMock = vi.mocked(usersService.getFollowing);
const getUserByIdMock = vi.mocked(usersService.getUserById);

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
  favoriteIds: ["recipe-3", "recipe-1", "recipe-2"],
  followingIds: ["64c8d958249fae54bae90bb8"],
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
      recipesCount: 3,
    },
    {
      id: "64c8d958249fae54bae90bb7",
      name: "Bob Smith",
      avatar: null,
      recipesCount: 0,
    },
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

describe("Users controller: get following", () => {
  const following: UserPublicProfile[] = [
    {
      id: "64c8d958249fae54bae90bb8",
      name: "Jane Doe",
      avatar: "https://example.com/jane.jpg",
      recipesCount: 3,
    },
    {
      id: "64c8d958249fae54bae90bb7",
      name: "Bob Smith",
      avatar: null,
      recipesCount: 0,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("responds with the users the authenticated user follows and logs it as info", async () => {
    getFollowingMock.mockResolvedValue(following);

    await getFollowing(req, res);

    expect(getFollowingMock).toHaveBeenCalledWith(USER_ID);
    expect(res.json).toHaveBeenCalledWith(following);
    expect(showRequestInfoLog).toHaveBeenCalledWith(
      "Current user following fetched",
      req,
      { userId: USER_ID, followingCount: following.length },
    );
  });

  it("responds with an empty list when the user follows nobody", async () => {
    getFollowingMock.mockResolvedValue([]);

    await getFollowing(req, res);

    expect(res.json).toHaveBeenCalledWith([]);
  });

  it("throws 401 and logs a warning when the request is not authenticated", async () => {
    const unauthenticatedReq = {} as Request;

    await expect(getFollowing(unauthenticatedReq, res)).rejects.toMatchObject({
      status: 401,
      message: UNAUTHORIZED_MESSAGE,
    });
    expect(getFollowingMock).not.toHaveBeenCalled();
    expect(showRequestWarningLog).toHaveBeenCalledWith(
      "Unauthorized request to current user following",
      unauthenticatedReq,
    );
  });

  it("passes database errors on to the error handler", async () => {
    getFollowingMock.mockRejectedValue(new Error("db down"));

    await expect(getFollowing(req, res)).rejects.toThrow("db down");
    expect(res.json).not.toHaveBeenCalled();
  });
});

describe("Users controller: get user by id", () => {
  const REQUESTED_USER_ID = "64c8d958249fae54bae90bb8";

  const requestedUser: UserDetails = {
    id: REQUESTED_USER_ID,
    name: "Jane Doe",
    email: "jane@example.com",
    avatar: "https://example.com/jane.jpg",
    recipesCount: 5,
    followersCount: 2,
  };

  const userByIdReq = {
    user: { id: USER_ID },
    params: { id: REQUESTED_USER_ID },
  } as unknown as Request;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("responds with the profile of the requested user, not the current one, and logs it as info", async () => {
    getUserByIdMock.mockResolvedValue(requestedUser);

    await getUserById(userByIdReq, res);

    expect(getUserByIdMock).toHaveBeenCalledWith(REQUESTED_USER_ID);
    expect(res.json).toHaveBeenCalledWith(requestedUser);
    expect(showRequestInfoLog).toHaveBeenCalledWith(
      "User profile fetched",
      userByIdReq,
      { userId: REQUESTED_USER_ID },
    );
  });

  it("throws 401 and logs a warning when the request is not authenticated", async () => {
    const unauthenticatedReq = {
      params: { id: REQUESTED_USER_ID },
    } as unknown as Request;

    await expect(getUserById(unauthenticatedReq, res)).rejects.toMatchObject({
      status: 401,
      message: UNAUTHORIZED_MESSAGE,
    });
    expect(getUserByIdMock).not.toHaveBeenCalled();
    expect(showRequestWarningLog).toHaveBeenCalledWith(
      "Unauthorized request to user profile",
      unauthenticatedReq,
    );
  });

  it("throws 404 and logs a warning when the user does not exist", async () => {
    getUserByIdMock.mockResolvedValue(null);

    await expect(getUserById(userByIdReq, res)).rejects.toMatchObject({
      status: 404,
      message: USER_NOT_FOUND_MESSAGE,
    });
    expect(res.json).not.toHaveBeenCalled();
    expect(showRequestWarningLog).toHaveBeenCalledWith(
      "User not found",
      userByIdReq,
      undefined,
      { userId: REQUESTED_USER_ID },
    );
  });

  it("passes database errors on to the error handler", async () => {
    getUserByIdMock.mockRejectedValue(new Error("db down"));

    await expect(getUserById(userByIdReq, res)).rejects.toThrow("db down");
    expect(res.json).not.toHaveBeenCalled();
  });
});
