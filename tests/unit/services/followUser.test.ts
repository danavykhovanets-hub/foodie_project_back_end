import { beforeEach, describe, expect, it, vi } from "vitest";

import { followUser } from "../../../src/services/usersService.ts";

import {
  USER_NOT_FOUND_MESSAGE,
  SELF_FOLLOW_MESSAGE,
  FOLLOW_ALREADY_EXISTS_MESSAGE,
} from "../../../src/constants/users.ts";

const { findUniqueMock, createMock } = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
  createMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    user: {
      findUnique: findUniqueMock,
    },
    follow: {
      create: createMock,
    },
  },
}));

const FOLLOWER_ID = "64c8d958249fae54bae90bb9";
const FOLLOWING_ID = "64c8d958249fae54bae90bb8";

describe("Users service: follow user", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    findUniqueMock.mockResolvedValue({
      id: FOLLOWING_ID,
    });
  });

  it("creates a follow relationship", async () => {
    await followUser(FOLLOWER_ID, FOLLOWING_ID);

    expect(createMock).toHaveBeenCalledWith({
      data: {
        followerId: FOLLOWER_ID,
        followingId: FOLLOWING_ID,
      },
    });
  });

  it("throws 400 when following yourself", async () => {
    await expect(followUser(FOLLOWER_ID, FOLLOWER_ID)).rejects.toMatchObject({
      status: 400,
      message: SELF_FOLLOW_MESSAGE,
    });

    expect(createMock).not.toHaveBeenCalled();
  });

  it("throws 404 when the target user does not exist", async () => {
    findUniqueMock.mockResolvedValue(null);

    await expect(followUser(FOLLOWER_ID, FOLLOWING_ID)).rejects.toMatchObject({
      status: 404,
      message: USER_NOT_FOUND_MESSAGE,
    });

    expect(createMock).not.toHaveBeenCalled();
  });

  it("throws 409 when the follow already exists", async () => {
    createMock.mockRejectedValue({
      code: "P2002",
    });

    await expect(followUser(FOLLOWER_ID, FOLLOWING_ID)).rejects.toMatchObject({
      status: 409,
      message: FOLLOW_ALREADY_EXISTS_MESSAGE,
    });
  });

  it("passes database errors to the caller", async () => {
    createMock.mockRejectedValue(new Error("db down"));

    await expect(followUser(FOLLOWER_ID, FOLLOWING_ID)).rejects.toThrow(
      "db down",
    );
  });
});
