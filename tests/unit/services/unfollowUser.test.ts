import { beforeEach, describe, expect, it, vi } from "vitest";

import { unfollowUser } from "../../../src/services/usersService.ts";

import { FOLLOW_NOT_FOUND_MESSAGE } from "../../../src/constants/users.ts";

const { deleteManyMock } = vi.hoisted(() => ({
  deleteManyMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    follow: {
      deleteMany: deleteManyMock,
    },
  },
}));

const FOLLOWER_ID = "64c8d958249fae54bae90bb9";
const FOLLOWING_ID = "64c8d958249fae54bae90bb8";

describe("Users service: unfollow user", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("removes a follow relationship", async () => {
    deleteManyMock.mockResolvedValue({ count: 1 });

    await unfollowUser(FOLLOWER_ID, FOLLOWING_ID);

    expect(deleteManyMock).toHaveBeenCalledWith({
      where: {
        followerId: FOLLOWER_ID,
        followingId: FOLLOWING_ID,
      },
    });
  });

  it("throws 404 when the follow does not exist", async () => {
    deleteManyMock.mockResolvedValue({ count: 0 });

    await expect(unfollowUser(FOLLOWER_ID, FOLLOWING_ID)).rejects.toMatchObject(
      {
        status: 404,
        message: FOLLOW_NOT_FOUND_MESSAGE,
      },
    );
  });

  it("passes database errors to the caller", async () => {
    deleteManyMock.mockRejectedValue(new Error("db down"));

    await expect(unfollowUser(FOLLOWER_ID, FOLLOWING_ID)).rejects.toThrow(
      "db down",
    );
  });
});
