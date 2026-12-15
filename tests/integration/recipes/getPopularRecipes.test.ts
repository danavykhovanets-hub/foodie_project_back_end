import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";
import { Prisma } from "../../../generated/prisma/client.ts";

const SUFFIX = randomUUID().slice(0, 8);

let owner: { id: string; name: string; avatar: string | null };
const recipeIds: Record<"top" | "tieA" | "tieB", string> = {
  top: "",
  tieA: "",
  tieB: "",
};

const ids = (body: { data: { id: string }[] }) => body.data.map((r) => r.id);

describe("GET /recipes/popular", () => {
  beforeAll(async () => {
    const [users, category] = await Promise.all([
      prisma.user.findMany({
        select: { id: true, name: true, avatar: true },
        orderBy: { id: "asc" },
        take: 3,
      }),
      prisma.category.findFirstOrThrow({
        select: { id: true },
        orderBy: { id: "asc" },
      }),
    ]);
    expect(users).toHaveLength(3);
    owner = users[0];

    // top: 3 favorites, tieA and tieB: 2 favorites each.
    const fixtures = [
      { key: "top", fans: users },
      { key: "tieA", fans: users.slice(0, 2) },
      { key: "tieB", fans: users.slice(1, 3) },
    ] as const;

    for (const fixture of fixtures) {
      const recipe = await prisma.recipe.create({
        data: {
          title: `Popular ${fixture.key} ${SUFFIX}`,
          description: `Fixture ${fixture.key}`,
          instructions: "Cook",
          thumb: `https://example.com/${fixture.key}.jpg`,
          ownerId: owner.id,
          categoryId: category.id,
          favoritedBy: {
            create: fixture.fans.map((fan) => ({ userId: fan.id })),
          },
        },
      });
      recipeIds[fixture.key] = recipe.id;
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    // Favorites are removed by the cascade.
    await prisma.recipe.deleteMany({
      where: { id: { in: Object.values(recipeIds).filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("responds 200 with 4 cards by default", async () => {
    const res = await request(app).get("/recipes/popular");

    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(["data"]);
    expect(res.body.data).toHaveLength(4);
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

  it("sorts by favorites count and breaks ties by id", async () => {
    const [firstTie, secondTie] = [recipeIds.tieA, recipeIds.tieB].sort();

    const res = await request(app).get("/recipes/popular?limit=3");

    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual([recipeIds.top, firstTie, secondTie]);
    expect(res.body.data[0]).toEqual({
      id: recipeIds.top,
      title: `Popular top ${SUFFIX}`,
      description: "Fixture top",
      thumb: "https://example.com/top.jpg",
      thumbPublicId: null,
      owner,
    });
  });

  it("honours the limit query parameter", async () => {
    const res = await request(app).get("/recipes/popular?limit=1");

    expect(res.status).toBe(200);
    expect(ids(res.body)).toEqual([recipeIds.top]);
  });

  it("ignores an empty limit", async () => {
    const res = await request(app).get("/recipes/popular?limit=");

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(4);
  });

  it.each(["limit=0", "limit=13", "limit=abc", "limit=1&limit=2"])(
    "responds 400 for %s",
    async (query) => {
      const res = await request(app).get(`/recipes/popular?${query}`);

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Validation failed");
      expect(res.body.details).toHaveProperty("limit");
    },
  );

  it("responds 500 when Prisma fails", async () => {
    vi.spyOn(prisma.recipe, "findMany").mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Can't reach database server", {
        code: "P1001",
        clientVersion: Prisma.prismaVersion.client,
      }),
    );

    const res = await request(app).get("/recipes/popular");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});
