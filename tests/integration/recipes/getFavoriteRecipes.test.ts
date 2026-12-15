import type { NextFunction, Request, Response } from "express";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import prisma from "../../../prisma/client.ts";
import app from "../../../src/app.ts";
import { Prisma } from "../../../generated/prisma/client.ts";

const { authenticatedUser } = vi.hoisted(() => ({
  authenticatedUser: { id: null as string | null },
}));

vi.mock("../../../src/middleware/authenticate.ts", async () => {
  const { default: createError } = await import("http-errors");
  const { UNAUTHORIZED_MESSAGE: message } = await import(
    "../../../src/constants/auth.ts"
  );
  return {
    default: (req: Request, _res: Response, next: NextFunction) => {
      if (!authenticatedUser.id) {
        return next(createError(401, message));
      }
      req.user = { id: authenticatedUser.id };
      next();
    },
  };
});

const USER_EMAIL = "recipes-favorites.user@example.com";
const STRANGER_EMAIL = "recipes-favorites.stranger@example.com";
const EMPTY_EMAIL = "recipes-favorites.empty@example.com";
const TEST_EMAILS = [USER_EMAIL, STRANGER_EMAIL, EMPTY_EMAIL];
const FAVORITES_COUNT = 10;
const PUBLIC_ID = "foodies/recipes/favorite-first";

let userId: string;
let emptyUserId: string;
let strangerFavoriteId: string;
// Most recently favorited first: the order GET /recipes/favorites must return.
let favoriteRecipeIds: string[];

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
};

const ids = (body: { data: { id: string }[] }) => body.data.map((r) => r.id);

describe("GET /recipes/favorites", () => {
  beforeAll(async () => {
    await removeTestData();

    const [user, stranger, emptyUser, category] = await Promise.all([
      prisma.user.create({
        data: { name: "User", email: USER_EMAIL, password: "hashed" },
      }),
      prisma.user.create({
        data: { name: "Stranger", email: STRANGER_EMAIL, password: "hashed" },
      }),
      prisma.user.create({
        data: { name: "Empty", email: EMPTY_EMAIL, password: "hashed" },
      }),
      prisma.category.findFirstOrThrow({ select: { id: true } }),
    ]);
    userId = user.id;
    emptyUserId = emptyUser.id;

    const base = Date.now() - 60_000;
    const recipes = [];
    for (let index = 0; index < FAVORITES_COUNT; index++) {
      recipes.push(
        await prisma.recipe.create({
          data: {
            title: `Favorite recipe ${index}`,
            description: `Fixture ${index}`,
            instructions: "Cook",
            thumb: `https://example.com/fav-${index}.jpg`,
            thumbPublicId: index === 0 ? PUBLIC_ID : null,
            createdAt: new Date(base + index * 1000),
            ownerId: stranger.id,
            categoryId: category.id,
          },
        }),
      );
    }

    // Favorited in the reverse order of creation: the oldest recipe is the latest favorite.
    await prisma.favorite.createMany({
      data: recipes.map(({ id }, index) => ({
        userId,
        recipeId: id,
        createdAt: new Date(base - index * 1000),
      })),
    });
    favoriteRecipeIds = recipes.map(({ id }) => id);

    const strangerFavorite = await prisma.recipe.create({
      data: {
        title: "Stranger favorite",
        instructions: "Cook",
        ownerId: stranger.id,
        categoryId: category.id,
      },
    });
    strangerFavoriteId = strangerFavorite.id;
    await prisma.favorite.create({
      data: { userId: stranger.id, recipeId: strangerFavorite.id },
    });
  });

  beforeEach(() => {
    authenticatedUser.id = userId;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("responds 200 with the first 9 favorites, most recently added first", async () => {
    const res = await request(app).get("/recipes/favorites");

    expect(res.status).toBe(200);
    expect(res.body.pagination).toEqual({
      total: FAVORITES_COUNT,
      page: 1,
      totalPages: 2,
      perPage: 9,
    });
    expect(ids(res.body)).toEqual(favoriteRecipeIds.slice(0, 9));
    expect(ids(res.body)).not.toContain(strangerFavoriteId);
  });

  it("returns cards with thumb and thumbPublicId as stored, without owner", async () => {
    const res = await request(app).get("/recipes/favorites?limit=2");

    expect(res.body.data).toEqual([
      {
        id: favoriteRecipeIds[0],
        title: "Favorite recipe 0",
        description: "Fixture 0",
        thumb: "https://example.com/fav-0.jpg",
        thumbPublicId: PUBLIC_ID,
      },
      {
        id: favoriteRecipeIds[1],
        title: "Favorite recipe 1",
        description: "Fixture 1",
        thumb: "https://example.com/fav-1.jpg",
        thumbPublicId: null,
      },
    ]);
  });

  it("returns the rest on the second page and an empty page beyond the last", async () => {
    const [second, third] = await Promise.all([
      request(app).get("/recipes/favorites?page=2"),
      request(app).get("/recipes/favorites?page=3"),
    ]);

    expect(ids(second.body)).toEqual(favoriteRecipeIds.slice(9));
    expect(third.status).toBe(200);
    expect(third.body.data).toEqual([]);
    expect(third.body.pagination.total).toBe(FAVORITES_COUNT);
  });

  it("responds 200 with an empty page when the user has no favorites", async () => {
    authenticatedUser.id = emptyUserId;

    const res = await request(app).get("/recipes/favorites");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      pagination: { total: 0, page: 1, totalPages: 0, perPage: 9 },
    });
  });

  it("responds 401 without authentication", async () => {
    authenticatedUser.id = null;

    const res = await request(app).get("/recipes/favorites");

    expect(res.status).toBe(401);
  });

  it.each([
    ["limit=13", "limit"],
    ["page=0", "page"],
  ])("responds 400 for %s", async (query, field) => {
    const res = await request(app).get(`/recipes/favorites?${query}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation failed");
    expect(res.body.details).toHaveProperty(field);
  });

  it("responds 500 when Prisma fails", async () => {
    vi.spyOn(prisma.favorite, "findMany").mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Can't reach database server", {
        code: "P1001",
        clientVersion: Prisma.prismaVersion.client,
      }),
    );

    const res = await request(app).get("/recipes/favorites");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});
