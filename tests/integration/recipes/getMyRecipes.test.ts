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

const OWNER_EMAIL = "recipes-my.owner@example.com";
const STRANGER_EMAIL = "recipes-my.stranger@example.com";
const EMPTY_EMAIL = "recipes-my.empty@example.com";
const TEST_EMAILS = [OWNER_EMAIL, STRANGER_EMAIL, EMPTY_EMAIL];
const OWN_RECIPES_COUNT = 10;
const PUBLIC_ID = "foodies/recipes/my-newest";

let ownerId: string;
let emptyUserId: string;
let strangerRecipeId: string;
// Newest first: the order GET /recipes/my must return.
let ownRecipeIds: string[];

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
};

const ids = (body: { data: { id: string }[] }) => body.data.map((r) => r.id);

describe("GET /recipes/my", () => {
  beforeAll(async () => {
    await removeTestData();

    const [owner, stranger, emptyUser, category] = await Promise.all([
      prisma.user.create({
        data: { name: "Owner", email: OWNER_EMAIL, password: "hashed" },
      }),
      prisma.user.create({
        data: { name: "Stranger", email: STRANGER_EMAIL, password: "hashed" },
      }),
      prisma.user.create({
        data: { name: "Empty", email: EMPTY_EMAIL, password: "hashed" },
      }),
      prisma.category.findFirstOrThrow({ select: { id: true } }),
    ]);
    ownerId = owner.id;
    emptyUserId = emptyUser.id;

    const base = Date.now() - 60_000;
    const created = [];
    for (let index = 0; index < OWN_RECIPES_COUNT; index++) {
      const isNewest = index === OWN_RECIPES_COUNT - 1;
      created.push(
        await prisma.recipe.create({
          data: {
            title: `My recipe ${index}`,
            description: `Fixture ${index}`,
            instructions: "Cook",
            thumb: `https://example.com/my-${index}.jpg`,
            thumbPublicId: isNewest ? PUBLIC_ID : null,
            createdAt: new Date(base + index * 1000),
            ownerId,
            categoryId: category.id,
          },
        }),
      );
    }
    ownRecipeIds = created.map(({ id }) => id).reverse();

    const strangerRecipe = await prisma.recipe.create({
      data: {
        title: "Stranger recipe",
        instructions: "Cook",
        createdAt: new Date(base + OWN_RECIPES_COUNT * 1000),
        ownerId: stranger.id,
        categoryId: category.id,
      },
    });
    strangerRecipeId = strangerRecipe.id;
  });

  beforeEach(() => {
    authenticatedUser.id = ownerId;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("responds 200 with the first 9 own recipes, newest first", async () => {
    const res = await request(app).get("/recipes/my");

    expect(res.status).toBe(200);
    expect(res.body.pagination).toEqual({
      total: OWN_RECIPES_COUNT,
      page: 1,
      totalPages: 2,
      perPage: 9,
    });
    expect(ids(res.body)).toEqual(ownRecipeIds.slice(0, 9));
    expect(ids(res.body)).not.toContain(strangerRecipeId);
  });

  it("returns cards with thumb and thumbPublicId as stored, without owner", async () => {
    const res = await request(app).get("/recipes/my?limit=2");

    expect(res.body.data).toEqual([
      {
        id: ownRecipeIds[0],
        title: `My recipe ${OWN_RECIPES_COUNT - 1}`,
        description: `Fixture ${OWN_RECIPES_COUNT - 1}`,
        thumb: `https://example.com/my-${OWN_RECIPES_COUNT - 1}.jpg`,
        thumbPublicId: PUBLIC_ID,
      },
      {
        id: ownRecipeIds[1],
        title: `My recipe ${OWN_RECIPES_COUNT - 2}`,
        description: `Fixture ${OWN_RECIPES_COUNT - 2}`,
        thumb: `https://example.com/my-${OWN_RECIPES_COUNT - 2}.jpg`,
        thumbPublicId: null,
      },
    ]);
  });

  it("returns the rest on the second page and an empty page beyond the last", async () => {
    const [second, third] = await Promise.all([
      request(app).get("/recipes/my?page=2"),
      request(app).get("/recipes/my?page=3"),
    ]);

    expect(ids(second.body)).toEqual(ownRecipeIds.slice(9));
    expect(third.status).toBe(200);
    expect(third.body.data).toEqual([]);
    expect(third.body.pagination.total).toBe(OWN_RECIPES_COUNT);
  });

  it("accepts the maximum limit of 12", async () => {
    const res = await request(app).get("/recipes/my?limit=12");

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(OWN_RECIPES_COUNT);
    expect(res.body.pagination.perPage).toBe(12);
  });

  it("responds 200 with an empty page when the user has no recipes", async () => {
    authenticatedUser.id = emptyUserId;

    const res = await request(app).get("/recipes/my");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      pagination: { total: 0, page: 1, totalPages: 0, perPage: 9 },
    });
  });

  it("responds 401 without authentication", async () => {
    authenticatedUser.id = null;

    const res = await request(app).get("/recipes/my");

    expect(res.status).toBe(401);
  });

  it.each([
    ["limit=13", "limit"],
    ["page=0", "page"],
    ["page=abc", "page"],
  ])("responds 400 for %s", async (query, field) => {
    const res = await request(app).get(`/recipes/my?${query}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation failed");
    expect(res.body.details).toHaveProperty(field);
  });

  it("responds 500 when Prisma fails", async () => {
    vi.spyOn(prisma.recipe, "findMany").mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Can't reach database server", {
        code: "P1001",
        clientVersion: Prisma.prismaVersion.client,
      }),
    );

    const res = await request(app).get("/recipes/my");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});
