import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";
import { Prisma } from "../../../generated/prisma/client.ts";

const MISSING_ID = "0".repeat(24);
const SUFFIX = randomUUID().slice(0, 8);
const PUBLIC_ID = `foodies/recipes/integration-${SUFFIX}`;

let owner: { id: string; name: string; avatar: string | null };
let otherOwnerId: string;
let categoryId: string;
let areaId: string;
let ingAId: string;
let ingBId: string;
const recipeIds: Record<"r1" | "r2" | "r3" | "r4" | "r5", string> = {
  r1: "",
  r2: "",
  r3: "",
  r4: "",
  r5: "",
};

const ids = (body: { data: { id: string }[] }) => body.data.map((r) => r.id);

describe("GET /recipes", () => {
  beforeAll(async () => {
    const [seedOwner, seedCategory] = await Promise.all([
      prisma.user.findFirstOrThrow({
        select: { id: true, name: true, avatar: true },
        orderBy: { id: "asc" },
      }),
      prisma.category.findFirstOrThrow({
        select: { id: true },
        orderBy: { id: "asc" },
      }),
    ]);
    owner = seedOwner;

    const otherOwner = await prisma.user.create({
      data: {
        name: "Search owner",
        email: `search-owner-${SUFFIX}@example.com`,
        password: "hashed",
      },
    });

    otherOwnerId = otherOwner.id;

    const [category, area, ingA, ingB] = await Promise.all([
      prisma.category.create({
        data: {
          name: `Search category ${SUFFIX}`,
          description: "Test category description",
        },
      }),
      prisma.area.create({ data: { name: `Search area ${SUFFIX}` } }),
      prisma.ingredient.create({ data: { name: `Search ingA ${SUFFIX}` } }),
      prisma.ingredient.create({ data: { name: `Search ingB ${SUFFIX}` } }),
    ]);
    categoryId = category.id;
    areaId = area.id;
    ingAId = ingA.id;
    ingBId = ingB.id;

    const base = Date.now() - 60_000;
    const fixtures = [
      { key: "r1", categoryId, areaId, ingredient: ingAId },
      { key: "r2", categoryId, areaId },
      { key: "r3", categoryId, ingredient: ingAId },
      { key: "r4", categoryId, thumbPublicId: PUBLIC_ID },
      { key: "r5", categoryId: seedCategory.id, ingredient: ingAId },
    ] as const;

    for (const [index, fixture] of fixtures.entries()) {
      const recipe = await prisma.recipe.create({
        data: {
          title: `Search ${fixture.key} ${SUFFIX}`,
          description: `Fixture ${fixture.key}`,
          instructions: "Cook",
          thumb: `https://example.com/${fixture.key}.jpg`,
          thumbPublicId:
            "thumbPublicId" in fixture ? fixture.thumbPublicId : null,
          createdAt: new Date(base + index * 1000),
          ownerId: fixture.key === "r2" ? otherOwnerId : owner.id,
          categoryId: fixture.categoryId,
          areaId: "areaId" in fixture ? fixture.areaId : null,
          ...("ingredient" in fixture && {
            ingredients: { create: [{ ingredientId: fixture.ingredient }] },
          }),
        },
      });
      recipeIds[fixture.key] = recipe.id;
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.recipe.deleteMany({
      where: { id: { in: Object.values(recipeIds).filter(Boolean) } },
    });
    if (otherOwnerId) {
      await prisma.user.delete({ where: { id: otherOwnerId } });
    }
    await prisma.ingredient.deleteMany({
      where: { id: { in: [ingAId, ingBId].filter(Boolean) } },
    });
    await Promise.all([
      categoryId && prisma.category.delete({ where: { id: categoryId } }),
      areaId && prisma.area.delete({ where: { id: areaId } }),
    ]);
    await prisma.$disconnect();
  });

  it("responds 200 with the first page of all recipes and cards only", async () => {
    const total = await prisma.recipe.count();

    const res = await request(app).get("/recipes");

    expect(res.status).toBe(200);
    expect(res.body.pagination).toEqual({
      total,
      page: 1,
      totalPages: Math.ceil(total / 12),
      perPage: 12,
    });
    expect(res.body.data).toHaveLength(Math.min(12, total));
    for (const card of res.body.data) {
      expect(Object.keys(card).sort()).toEqual([
        "description",
        "id",
        "owner",
        "thumb",
        "thumbPublicId",
        "title",
      ]);
      expect(Object.keys(card.owner).sort()).toEqual(["avatar", "id", "name"]);
    }
  });

  it("filters by categoryId, newest first", async () => {
    const res = await request(app).get(`/recipes?categoryId=${categoryId}`);

    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual([
      recipeIds.r4,
      recipeIds.r3,
      recipeIds.r2,
      recipeIds.r1,
    ]);
    expect(res.body.data[0]).toEqual({
      id: recipeIds.r4,
      title: `Search r4 ${SUFFIX}`,
      description: "Fixture r4",
      thumb: "https://example.com/r4.jpg",
      thumbPublicId: PUBLIC_ID,
      owner,
    });
  });

  it("filters by areaId", async () => {
    const res = await request(app).get(`/recipes?areaId=${areaId}`);

    expect(ids(res.body)).toEqual([recipeIds.r2, recipeIds.r1]);
  });

  it("filters by ingredientId across categories", async () => {
    const res = await request(app).get(`/recipes?ingredientId=${ingAId}`);

    expect(ids(res.body)).toEqual([recipeIds.r5, recipeIds.r3, recipeIds.r1]);
  });

  it("filters by ownerId", async () => {
    const res = await request(app).get(`/recipes?ownerId=${otherOwnerId}`);

    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual([recipeIds.r2]);
    expect(res.body.data[0].owner.id).toBe(otherOwnerId);
    expect(res.body.pagination.total).toBe(1);
  });

  it("combines ownerId with categoryId and pagination", async () => {
    const page1 = await request(app).get(
      `/recipes?ownerId=${owner.id}&categoryId=${categoryId}&limit=2&page=1`,
    );

    const page2 = await request(app).get(
      `/recipes?ownerId=${owner.id}&categoryId=${categoryId}&limit=2&page=2`,
    );

    expect(page1.status).toBe(200);
    expect(page2.status).toBe(200);

    expect(ids(page1.body)).toEqual([recipeIds.r4, recipeIds.r3]);
    expect(ids(page2.body)).toEqual([recipeIds.r1]);

    expect(page2.body.pagination).toEqual({
      total: 3,
      page: 2,
      totalPages: 2,
      perPage: 2,
    });
  });

  it("returns empty data when owner exists but no recipes match", async () => {
    const res = await request(app).get(
      `/recipes?ownerId=${otherOwnerId}&ingredientId=${ingAId}`,
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      pagination: {
        total: 0,
        page: 1,
        totalPages: 0,
        perPage: 12,
      },
    });
  });

  it("combines filters with AND", async () => {
    const twoFilters = await request(app).get(
      `/recipes?categoryId=${categoryId}&ingredientId=${ingAId}`,
    );
    const threeFilters = await request(app).get(
      `/recipes?categoryId=${categoryId}&areaId=${areaId}&ingredientId=${ingAId}`,
    );

    expect(ids(twoFilters.body)).toEqual([recipeIds.r3, recipeIds.r1]);
    expect(ids(threeFilters.body)).toEqual([recipeIds.r1]);
  });

  it("paginates with skip, limit and pagination meta", async () => {
    const page1 = await request(app).get(
      `/recipes?categoryId=${categoryId}&limit=3&page=1`,
    );
    const page2 = await request(app).get(
      `/recipes?categoryId=${categoryId}&limit=3&page=2`,
    );

    expect(ids(page1.body)).toEqual([recipeIds.r4, recipeIds.r3, recipeIds.r2]);
    expect(ids(page2.body)).toEqual([recipeIds.r1]);
    expect(page2.body.pagination).toEqual({
      total: 4,
      page: 2,
      totalPages: 2,
      perPage: 3,
    });
  });

  it("responds 200 with empty data when page is beyond totalPages", async () => {
    const res = await request(app).get(`/recipes?categoryId=${categoryId}&page=99`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      pagination: { total: 4, page: 99, totalPages: 1, perPage: 12 },
    });
  });

  it.each([
    ["categoryId", "Category not found"],
    ["areaId", "Area not found"],
    ["ingredientId", "Ingredient not found"],
    ["ownerId", "User not found"],
  ])("responds 400 when %s does not exist", async (param, error) => {
    const res = await request(app).get(`/recipes?${param}=${MISSING_ID}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
  });

  it("responds 400 for a non-existent filter combined with existing ones", async () => {
    const res = await request(app).get(
      `/recipes?categoryId=${categoryId}&areaId=${MISSING_ID}&ingredientId=${ingAId}`,
    );

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Area not found" });
  });

  it("responds 200 with empty data when all filters exist but nothing matches", async () => {
    const res = await request(app).get(
      `/recipes?categoryId=${categoryId}&areaId=${areaId}&ingredientId=${ingBId}`,
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      pagination: { total: 0, page: 1, totalPages: 0, perPage: 12 },
    });
  });

  it("responds 200 with empty data when the ingredient exists but no recipe uses it", async () => {
    const res = await request(app).get(`/recipes?ingredientId=${ingBId}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.total).toBe(0);
  });

  it("ignores empty query parameters", async () => {
    const [empty, none] = await Promise.all([
      request(app).get(
        "/recipes?categoryId=&ingredientId=&ownerId=&page=&limit=",
      ),
      request(app).get("/recipes"),
    ]);

    expect(empty.status).toBe(200);
    expect(empty.body).toEqual(none.body);
  });

  it.each([
    ["page=abc", "page"],
    ["categoryId=bad", "categoryId"],
    ["ownerId=bad", "ownerId"],
    ["page=1&page=2", "page"],
    ["limit=13", "limit"],
  ])("responds 400 for %s", async (query, field) => {
    const res = await request(app).get(`/recipes?${query}`);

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

    const res = await request(app).get("/recipes");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});
