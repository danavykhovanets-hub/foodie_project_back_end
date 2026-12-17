import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getCurrentUser,
  getFollowers,
  getFollowing,
  getUserById,
} from "../../../src/services/usersService.ts";

const { findUniqueMock, findManyFollowsMock } = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
  findManyFollowsMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    user: { findUnique: findUniqueMock },
    follow: { findMany: findManyFollowsMock },
  },
}));

const USER_ID = "64c8d958249fae54bae90bb9";

const dbUser = {
  id: USER_ID,
  name: "John Doe",
  email: "john@example.com",
  avatar: "https://example.com/avatar.jpg",
  favorites: [
    { recipeId: "recipe-3" },
    { recipeId: "recipe-1" },
    { recipeId: "recipe-2" },
  ],
  following: [{ followingId: "64c8d958249fae54bae90bb8" }],
  _count: { recipes: 4, followers: 2, following: 1 },
};

describe("Users service: get current user", () => {
  beforeEach(() => {
    findUniqueMock.mockReset();
  });

  it("returns the profile with the counters as flat fields", async () => {
    findUniqueMock.mockResolvedValue(dbUser);

    const result = await getCurrentUser(USER_ID);

    expect(result).toEqual({
      id: USER_ID,
      name: "John Doe",
      email: "john@example.com",
      avatar: "https://example.com/avatar.jpg",
      recipesCount: 4,
      favoritesCount: 3,
      followersCount: 2,
      followingCount: 1,
      favoriteIds: ["recipe-3", "recipe-1", "recipe-2"],
      followingIds: ["64c8d958249fae54bae90bb8"],
    });
  });

  it("returns an empty favoriteIds list when the user has no favorites", async () => {
    findUniqueMock.mockResolvedValue({
      ...dbUser,
      favorites: [],
    });

    const result = await getCurrentUser(USER_ID);

    expect(result).toMatchObject({ favoritesCount: 0, favoriteIds: [] });
  });

  it("returns an empty followingIds list when the user follows nobody", async () => {
    findUniqueMock.mockResolvedValue({
      ...dbUser,
      following: [],
      _count: {
        ...dbUser._count,
        following: 0,
      },
    });

    const result = await getCurrentUser(USER_ID);

    expect(result).toMatchObject({
      followingCount: 0,
      followingIds: [],
    });
  });

  it("returns null when the user does not exist", async () => {
    findUniqueMock.mockResolvedValue(null);

    expect(await getCurrentUser(USER_ID)).toBeNull();
  });

  it("queries by id, counts the statistics in the database and never selects the password", async () => {
    findUniqueMock.mockResolvedValue(null);

    await getCurrentUser(USER_ID);

    const [query] = findUniqueMock.mock.calls[0];
    expect(query.where).toEqual({ id: USER_ID });
    expect(query.select).not.toHaveProperty("password");
    expect(query.select._count).toEqual({
      select: {
        recipes: true,
        followers: true,
        following: true,
      },
    });
    expect(query.select.favorites).toEqual({
      select: { recipeId: true },
      orderBy: [{ createdAt: "desc" }, { recipeId: "desc" }],
    });
    expect(query.select.following).toEqual({
      select: { followingId: true },
      orderBy: [{ createdAt: "desc" }, { followingId: "desc" }],
    });
  });

  it("lets database errors through to the caller", async () => {
    findUniqueMock.mockRejectedValue(new Error("db down"));

    await expect(getCurrentUser(USER_ID)).rejects.toThrow("db down");
  });
});

describe("Users service: get followers", () => {
  const jane = {
    id: "64c8d958249fae54bae90bb8",
    name: "Jane Doe",
    avatar: "https://example.com/jane.jpg",
    _count: { recipes: 3 },
  };
  const bob = {
    id: "64c8d958249fae54bae90bb7",
    name: "Bob Smith",
    avatar: null,
    _count: { recipes: 0 },
  };

  beforeEach(() => {
    findManyFollowsMock.mockReset();
  });

  it("returns the public profiles of the followers as a flat list", async () => {
    findManyFollowsMock.mockResolvedValue([
      { follower: jane },
      { follower: bob },
    ]);

    expect(await getFollowers(USER_ID)).toEqual([
      {
        id: jane.id,
        name: jane.name,
        avatar: jane.avatar,
        recipesCount: 3,
      },
      {
        id: bob.id,
        name: bob.name,
        avatar: bob.avatar,
        recipesCount: 0,
      },
    ]);
  });

  it("returns an empty list when nobody follows the user", async () => {
    findManyFollowsMock.mockResolvedValue([]);

    expect(await getFollowers(USER_ID)).toEqual([]);
  });

  it("queries the follows by followingId, newest first, and selects only public fields", async () => {
    findManyFollowsMock.mockResolvedValue([]);

    await getFollowers(USER_ID);

    expect(findManyFollowsMock).toHaveBeenCalledWith({
      where: { followingId: USER_ID },
      select: {
        follower: {
          select: {
            id: true,
            name: true,
            avatar: true,
            _count: { select: { recipes: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  });

  it("lets database errors through to the caller", async () => {
    findManyFollowsMock.mockRejectedValue(new Error("db down"));

    await expect(getFollowers(USER_ID)).rejects.toThrow("db down");
  });
});

describe("Users service: get following", () => {
  const jane = {
    id: "64c8d958249fae54bae90bb8",
    name: "Jane Doe",
    avatar: "https://example.com/jane.jpg",
    _count: { recipes: 3 },
  };
  const bob = {
    id: "64c8d958249fae54bae90bb7",
    name: "Bob Smith",
    avatar: null,
    _count: { recipes: 0 },
  };

  beforeEach(() => {
    findManyFollowsMock.mockReset();
  });

  it("returns the public profiles of the followed users as a flat list", async () => {
    findManyFollowsMock.mockResolvedValue([
      { following: jane },
      { following: bob },
    ]);

    expect(await getFollowing(USER_ID)).toEqual([
      {
        id: jane.id,
        name: jane.name,
        avatar: jane.avatar,
        recipesCount: 3,
      },
      {
        id: bob.id,
        name: bob.name,
        avatar: bob.avatar,
        recipesCount: 0,
      },
    ]);
  });

  it("returns an empty list when the user follows nobody", async () => {
    findManyFollowsMock.mockResolvedValue([]);

    expect(await getFollowing(USER_ID)).toEqual([]);
  });

  it("queries the follows by followerId, newest first, and selects only public fields", async () => {
    findManyFollowsMock.mockResolvedValue([]);

    await getFollowing(USER_ID);

    expect(findManyFollowsMock).toHaveBeenCalledWith({
      where: { followerId: USER_ID },
      select: {
        following: {
          select: {
            id: true,
            name: true,
            avatar: true,
            _count: { select: { recipes: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  });

  it("lets database errors through to the caller", async () => {
    findManyFollowsMock.mockRejectedValue(new Error("db down"));

    await expect(getFollowing(USER_ID)).rejects.toThrow("db down");
  });
});

describe("Users service: get user by id", () => {
  beforeEach(() => {
    findUniqueMock.mockReset();
  });

  it("returns the profile with the counters as flat fields", async () => {
    findUniqueMock.mockResolvedValue({
      id: USER_ID,
      name: "John Doe",
      email: "john@example.com",
      avatar: null,
      _count: { recipes: 4, followers: 2 },
    });

    expect(await getUserById(USER_ID)).toEqual({
      id: USER_ID,
      name: "John Doe",
      email: "john@example.com",
      avatar: null,
      recipesCount: 4,
      followersCount: 2,
    });
  });

  it("returns null when the user does not exist", async () => {
    findUniqueMock.mockResolvedValue(null);

    expect(await getUserById(USER_ID)).toBeNull();
  });

  it("queries by id and selects only the profile fields and the two counters", async () => {
    findUniqueMock.mockResolvedValue(null);

    await getUserById(USER_ID);

    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { id: USER_ID },
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true,
        _count: { select: { recipes: true, followers: true } },
      },
    });
  });

  it("lets database errors through to the caller", async () => {
    findUniqueMock.mockRejectedValue(new Error("db down"));

    await expect(getUserById(USER_ID)).rejects.toThrow("db down");
  });
});
