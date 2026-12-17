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
const NO_FAVORITES_USER_EMAIL = "users-me.no-favorites@example.com";
const TEST_EMAILS = [
  CURRENT_USER_EMAIL,
  OTHER_USER_EMAIL,
  NO_FAVORITES_USER_EMAIL,
];
const TEST_CATEGORY_NAME = "users-me integration test category";

const FAVORITE_RECIPE_IDS = [1, 2, 3, 4, 5].map(
  (n) => `usersmefavoriterecipe0${n}`,
);
const [FAV_1, FAV_2, FAV_3, FAV_4, FAV_5] = FAVORITE_RECIPE_IDS;
const BASE_TIME = Date.parse("2026-01-01T00:00:00.000Z");
const at = (minutes: number) => new Date(BASE_TIME + minutes * 60_000);

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
  await prisma.category.deleteMany({ where: { name: TEST_CATEGORY_NAME } });
};

describe("GET /users/me", () => {
  let currentUserId: string;
  let noFavoritesUserId: string;
  let otherUserFavoriteId: string;

  beforeAll(async () => {
    await removeTestData();

    const [currentUser, otherUser, noFavoritesUser, category] =
      await Promise.all([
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
        prisma.user.create({
          data: {
            name: "No Favorites User",
            email: NO_FAVORITES_USER_EMAIL,
            password: "hashed-password",
          },
        }),
        prisma.category.create({
          data: {
            name: TEST_CATEGORY_NAME,
            description: "Test category description",
          },
        }),
      ]);
    currentUserId = currentUser.id;
    noFavoritesUserId = noFavoritesUser.id;

    const [ownRecipe] = await Promise.all(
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
    otherUserFavoriteId = ownRecipe.id;

    await prisma.recipe.createMany({
      data: FAVORITE_RECIPE_IDS.map((id, index) => ({
        id,
        title: `Favorite recipe ${index + 1}`,
        instructions: "Cook it",
        categoryId: category.id,
        ownerId: otherUser.id,
        createdAt: at(index),
      })),
    });

    // Added-to-favorites order is opposite to both id and recipe creation order;
    // FAV_4 and FAV_5 share a timestamp to check the recipeId tiebreak.
    await prisma.favorite.createMany({
      data: [
        { userId: currentUser.id, recipeId: FAV_5, createdAt: at(10) },
        { userId: currentUser.id, recipeId: FAV_4, createdAt: at(10) },
        { userId: currentUser.id, recipeId: FAV_3, createdAt: at(11) },
        { userId: currentUser.id, recipeId: FAV_2, createdAt: at(12) },
        { userId: currentUser.id, recipeId: FAV_1, createdAt: at(13) },
        { userId: otherUser.id, recipeId: ownRecipe.id, createdAt: at(14) },
      ],
    });
    await prisma.follow.createMany({
      data: [
        { followerId: otherUser.id, followingId: currentUser.id },
        { followerId: currentUser.id, followingId: noFavoritesUser.id },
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
      favoritesCount: 5,
      followersCount: 1,
      followingCount: 1,
      favoriteIds: [FAV_1, FAV_2, FAV_3, FAV_5, FAV_4],
      followingIds: [noFavoritesUserId],
    });
    expect(response.body.favoriteIds).not.toContain(otherUserFavoriteId);
    expect(response.body.favoritesCount).toBe(response.body.favoriteIds.length);
  });

  it("returns an empty favoriteIds list when the user has no favorites", async () => {
    authenticatedUser.id = noFavoritesUserId;

    const response = await request(app).get("/users/me");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      favoritesCount: 0,
      favoriteIds: [],
      followingCount: 0,
      followingIds: [],
    });
  });

  it("updates followingIds after follow and unfollow", async () => {
    authenticatedUser.id = noFavoritesUserId;

    const followResponse = await request(app).post(
      `/users/${currentUserId}/follow`,
    );

    expect(followResponse.status).toBe(201);

    const profileAfterFollow = await request(app).get("/users/me");

    expect(profileAfterFollow.status).toBe(200);
    expect(profileAfterFollow.body).toMatchObject({
      followingCount: 1,
      followingIds: [currentUserId],
    });

    const unfollowResponse = await request(app).delete(
      `/users/${currentUserId}/follow`,
    );

    expect(unfollowResponse.status).toBe(204);

    const profileAfterUnfollow = await request(app).get("/users/me");

    expect(profileAfterUnfollow.status).toBe(200);
    expect(profileAfterUnfollow.body).toMatchObject({
      followingCount: 0,
      followingIds: [],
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
