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
import { UNAUTHORIZED_MESSAGE } from "../../../src/constants/auth.ts";
import { USER_NOT_FOUND_MESSAGE } from "../../../src/constants/users.ts";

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

const CURRENT_USER_EMAIL = "users-me.current@example.com";
const OTHER_USER_EMAIL = "users-me.other@example.com";
const TEST_EMAILS = [CURRENT_USER_EMAIL, OTHER_USER_EMAIL];
const TEST_CATEGORY_NAME = "users-me integration test category";

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
  await prisma.category.deleteMany({ where: { name: TEST_CATEGORY_NAME } });
};

describe("GET /users/me", () => {
  let currentUserId: string;

  beforeAll(async () => {
    await removeTestData();

    const [currentUser, otherUser, category] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Current User",
          email: CURRENT_USER_EMAIL,
          password: "hashed-password",
        },
      }),
      prisma.user.create({
        data: {
          name: "Other User",
          email: OTHER_USER_EMAIL,
          password: "hashed-password",
        },
      }),
      prisma.category.create({ data: { name: TEST_CATEGORY_NAME } }),
    ]);
    currentUserId = currentUser.id;

    const [favoriteRecipe] = await Promise.all(
      ["First recipe", "Second recipe"].map((title) =>
        prisma.recipe.create({
          data: {
            title,
            instructions: "Cook it",
            categoryId: category.id,
            ownerId: currentUser.id,
          },
        }),
      ),
    );

    await prisma.favorite.create({
      data: { userId: currentUser.id, recipeId: favoriteRecipe.id },
    });
    await prisma.follow.createMany({
      data: [
        { followerId: otherUser.id, followingId: currentUser.id },
        { followerId: currentUser.id, followingId: otherUser.id },
      ],
    });
  });

  beforeEach(() => {
    authenticatedUser.id = null;
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("returns the profile and statistics of the current user", async () => {
    authenticatedUser.id = currentUserId;

    const response = await request(app).get("/users/me");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: currentUserId,
      name: "Current User",
      email: CURRENT_USER_EMAIL,
      avatar: null,
      recipesCount: 2,
      favoritesCount: 1,
      followersCount: 1,
      followingCount: 1,
    });
  });

  it("responds 401 when the request is not authenticated", async () => {
    const response = await request(app).get("/users/me");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: UNAUTHORIZED_MESSAGE });
  });

  it("responds 404 when the authenticated user no longer exists", async () => {
    authenticatedUser.id = "deleted-user-id";

    const response = await request(app).get("/users/me");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: USER_NOT_FOUND_MESSAGE });
  });

  it("responds 500 when the database fails", async () => {
    authenticatedUser.id = currentUserId;
    const findUniqueSpy = vi
      .spyOn(prisma.user, "findUnique")
      .mockRejectedValueOnce(new Error("db down"));

    const response = await request(app).get("/users/me");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });

    findUniqueSpy.mockRestore();
  });
});
