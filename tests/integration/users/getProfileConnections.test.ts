import type { NextFunction, Request, Response } from "express";
import request from "supertest";

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import prisma from "../../../prisma/client.ts";
import app from "../../../src/app.ts";

const { authenticatedUser } = vi.hoisted(() => ({
  authenticatedUser: { id: null as string | null },
}));

vi.mock("../../../src/middleware/authenticate.ts", () => ({
  default: (req: Request, _res: Response, next: NextFunction) => {
    if (authenticatedUser.id) {
      req.user = { id: authenticatedUser.id };
    }

    next();
  },
}));

const TEST_EMAILS = [
  "connections.owner@example.com",
  "connections.older@example.com",
  "connections.newer@example.com",
  "connections.viewer@example.com",
];

let ownerId: string;
let olderId: string;
let newerId: string;
let viewerId: string;

const newestRecipeIds: string[] = [];

const createUser = (name: string, email: string) =>
  prisma.user.create({
    data: {
      name,
      email,
      password: "hashed-password",
    },
  });

const removeTestData = async () => {
  await prisma.user.deleteMany({
    where: {
      email: { in: TEST_EMAILS },
    },
  });
};

describe("Profile connections", () => {
  beforeAll(async () => {
    await removeTestData();

    const [owner, older, newer, viewer, category] = await Promise.all([
      createUser("Owner", TEST_EMAILS[0]),
      createUser("Older", TEST_EMAILS[1]),
      createUser("Newer", TEST_EMAILS[2]),
      createUser("Viewer", TEST_EMAILS[3]),
      prisma.category.findFirstOrThrow({
        select: { id: true },
      }),
    ]);

    ownerId = owner.id;
    olderId = older.id;
    newerId = newer.id;
    viewerId = viewer.id;

    const olderDate = new Date("2026-01-01T10:00:00Z");
    const newerDate = new Date("2026-01-02T10:00:00Z");

    await prisma.follow.createMany({
      data: [
        {
          followerId: olderId,
          followingId: ownerId,
          createdAt: olderDate,
        },
        {
          followerId: newerId,
          followingId: ownerId,
          createdAt: newerDate,
        },
        {
          followerId: ownerId,
          followingId: olderId,
          createdAt: olderDate,
        },
        {
          followerId: ownerId,
          followingId: viewerId,
          createdAt: newerDate,
        },
      ],
    });

    for (let index = 1; index <= 5; index++) {
      const recipe = await prisma.recipe.create({
        data: {
          title: `Test recipe ${index}`,
          instructions: "Cook",
          ownerId: newerId,
          categoryId: category.id,
          createdAt: new Date(Date.UTC(2026, 0, index)),
        },
      });

      newestRecipeIds.unshift(recipe.id);
    }
  });

  beforeEach(() => {
    authenticatedUser.id = viewerId;
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("returns followers of another profile with pagination", async () => {
    const response = await request(app).get(
      `/users/${ownerId}/followers?page=1&limit=1`,
    );

    expect(response.status).toBe(200);

    expect(response.body.pagination).toEqual({
      total: 2,
      page: 1,
      totalPages: 2,
      perPage: 1,
    });

    expect(response.body.data).toHaveLength(1);

    const follower = response.body.data[0];

    expect(follower.id).toBe(newerId);
    expect(follower.name).toBe("Newer");
    expect(follower.recipesCount).toBe(5);
    expect(follower.recentRecipes).toHaveLength(4);

    expect(
      follower.recentRecipes.map((recipe: { id: string }) => recipe.id),
    ).toEqual(newestRecipeIds.slice(0, 4));

    expect(follower).not.toHaveProperty("password");
    expect(follower).not.toHaveProperty("email");
  });

  it("returns the second page of followers", async () => {
    const response = await request(app).get(
      `/users/${ownerId}/followers?page=2&limit=1`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(olderId);
    expect(response.body.data[0].recentRecipes).toEqual([]);
  });

  it("returns the current user's following list", async () => {
    authenticatedUser.id = ownerId;

    const response = await request(app).get(`/users/${ownerId}/following`);

    expect(response.status).toBe(200);

    expect(response.body.data.map((user: { id: string }) => user.id)).toEqual([
      viewerId,
      olderId,
    ]);

    expect(response.body.pagination).toEqual({
      total: 2,
      page: 1,
      totalPages: 1,
      perPage: 5,
    });
  });

  it("paginates the current user's following list", async () => {
    authenticatedUser.id = ownerId;

    const response = await request(app).get(
      `/users/${ownerId}/following?page=2&limit=1`,
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(olderId);

    expect(response.body.pagination).toEqual({
      total: 2,
      page: 2,
      totalPages: 2,
      perPage: 1,
    });
  });

  it("returns an empty followers list", async () => {
    const response = await request(app).get(`/users/${newerId}/followers`);

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      data: [],
      pagination: {
        total: 0,
        page: 1,
        totalPages: 0,
        perPage: 5,
      },
    });
  });

  it("returns an empty following list", async () => {
    const response = await request(app).get(`/users/${viewerId}/following`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination.total).toBe(0);
  });

  it("rejects access to another user's following list", async () => {
    const response = await request(app).get(`/users/${ownerId}/following`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: "Following list is private",
    });
  });

  it("returns 404 for a non-existent profile", async () => {
    const response = await request(app).get(
      `/users/${"0".repeat(24)}/followers`,
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: "User not found",
    });
  });

  it.each(["followers", "following"])(
    "requires authentication for %s",
    async (tab) => {
      authenticatedUser.id = null;

      const response = await request(app).get(`/users/${ownerId}/${tab}`);

      expect(response.status).toBe(401);
    },
  );

  it.each(["followers", "following"])(
    "rejects invalid pagination for %s",
    async (tab) => {
      const response = await request(app).get(
        `/users/${viewerId}/${tab}?page=0`,
      );

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Validation failed");
    },
  );

  it.each(["followers", "following"])(
    "rejects invalid user ID for %s",
    async (tab) => {
      const response = await request(app).get(`/users/bad/${tab}`);

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Validation failed");
    },
  );
});
