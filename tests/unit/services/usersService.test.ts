import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCurrentUser } from "../../../src/services/usersService.ts";

const { findUniqueMock } = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: { user: { findUnique: findUniqueMock } },
}));

const USER_ID = "64c8d958249fae54bae90bb9";

const dbUser = {
  id: USER_ID,
  name: "John Doe",
  email: "john@example.com",
  avatar: "https://example.com/avatar.jpg",
  _count: { recipes: 4, favorites: 3, followers: 2, following: 1 },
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
        favorites: true,
        followers: true,
        following: true,
      },
    });
  });

  it("lets database errors through to the caller", async () => {
    findUniqueMock.mockRejectedValue(new Error("db down"));

    await expect(getCurrentUser(USER_ID)).rejects.toThrow("db down");
  });
});
