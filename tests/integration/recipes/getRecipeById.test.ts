import request from "supertest";
import { v2 as cloudinary } from "cloudinary";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";
import { Prisma } from "../../../generated/prisma/client.ts";

const MISSING_ID = "0".repeat(24);
const PUBLIC_ID = "foodies/recipes/integration-details";
const UPLOADED_THUMB = "https://example.com/uploaded.jpg";

type IngredientRow = { id: string; name: string; img: string | null };

let owner: { id: string; name: string; avatar: string | null };
let category: { id: string; name: string };
let area: { id: string; name: string };
let ingredients: IngredientRow[];
let fullRecipeId: string;
let bareRecipeId: string;
let uploadedRecipeId: string;

const byId = <T extends { id: string }>(a: T, b: T) => a.id.localeCompare(b.id);

describe("GET /recipes/:id", () => {
  beforeAll(async () => {
    cloudinary.config({ cloud_name: "test-cloud" });

    [owner, category, area, ingredients] = await Promise.all([
      prisma.user.findFirstOrThrow({
        select: { id: true, name: true, avatar: true },
        orderBy: { id: "asc" },
      }),
      prisma.category.findFirstOrThrow({
        select: { id: true, name: true },
        orderBy: { id: "asc" },
      }),
      prisma.area.findFirstOrThrow({
        select: { id: true, name: true },
        orderBy: { id: "asc" },
      }),
      prisma.ingredient.findMany({
        select: { id: true, name: true, img: true },
        orderBy: { id: "asc" },
        take: 2,
      }),
    ]);

    const fullRecipe = await prisma.recipe.create({
      data: {
        title: "Integration full recipe",
        description: "Has every relation",
        instructions: "Mix and bake",
        thumb: "https://example.com/full.jpg",
        time: 45,
        ownerId: owner.id,
        categoryId: category.id,
        areaId: area.id,
        ingredients: {
          create: [
            { ingredientId: ingredients[0].id, measure: "200g" },
            { ingredientId: ingredients[1].id, measure: null },
          ],
        },
      },
    });

    const bareRecipe = await prisma.recipe.create({
      data: {
        title: "Integration bare recipe",
        instructions: "Nothing to add",
        ownerId: owner.id,
        categoryId: category.id,
      },
    });

    const uploadedRecipe = await prisma.recipe.create({
      data: {
        title: "Integration uploaded recipe",
        instructions: "Has a Cloudinary photo",
        thumb: UPLOADED_THUMB,
        thumbPublicId: PUBLIC_ID,
        ownerId: owner.id,
        categoryId: category.id,
      },
    });

    fullRecipeId = fullRecipe.id;
    bareRecipeId = bareRecipe.id;
    uploadedRecipeId = uploadedRecipe.id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await prisma.recipe.deleteMany({
      where: {
        id: { in: [fullRecipeId, bareRecipeId, uploadedRecipeId].filter(Boolean) },
      },
    });
    await prisma.$disconnect();
  });

  it("responds 200 with all recipe fields, category, area, owner and ingredients", async () => {
    const res = await request(app).get(`/recipes/${fullRecipeId}`);

    expect(res.status).toBe(200);

    const { ingredients: received, ...rest } = res.body;

    expect(rest).toEqual({
      id: fullRecipeId,
      title: "Integration full recipe",
      description: "Has every relation",
      instructions: "Mix and bake",
      thumb: "https://example.com/full.jpg",
      time: 45,
      category,
      area,
      owner,
    });
    expect([...received].sort(byId)).toEqual(
      [
        { ...ingredients[0], measure: "200g" },
        { ...ingredients[1], measure: null },
      ].sort(byId),
    );
  });

  it("returns measure flat next to id, name and img, not nested in ingredient", async () => {
    const res = await request(app).get(`/recipes/${fullRecipeId}`);

    expect(res.body.ingredients).toHaveLength(2);
    for (const ingredient of res.body.ingredients) {
      expect(Object.keys(ingredient).sort()).toEqual([
        "id",
        "img",
        "measure",
        "name",
      ]);
      expect(ingredient).not.toHaveProperty("ingredient");
    }
  });

  it("responds 200 with an empty ingredients array and null area when they are absent", async () => {
    const res = await request(app).get(`/recipes/${bareRecipeId}`);

    expect(res.status).toBe(200);
    expect(res.body.ingredients).toEqual([]);
    expect(res.body.area).toBeNull();
    expect(res.body.description).toBeNull();
    expect(res.body.thumb).toBeNull();
    expect(res.body.time).toBeNull();
  });

  it("returns a resized Cloudinary copy of an uploaded photo when optimization is on", async () => {
    vi.stubEnv("CLOUDINARY_OPTIMIZE_RECIPE_IMAGE", "true");

    const res = await request(app).get(`/recipes/${uploadedRecipeId}`);

    expect(res.status).toBe(200);
    expect(res.body.thumb).toMatch(
      new RegExp(
        `^https://res\\.cloudinary\\.com/test-cloud/image/upload/.*c_limit.*w_1408.*/${PUBLIC_ID}`,
      ),
    );
    expect(res.body).not.toHaveProperty("thumbPublicId");
  });

  it("returns the original photo when optimization is off", async () => {
    vi.stubEnv("CLOUDINARY_OPTIMIZE_RECIPE_IMAGE", "false");

    const res = await request(app).get(`/recipes/${uploadedRecipeId}`);

    expect(res.body.thumb).toBe(UPLOADED_THUMB);
  });

  it("returns the original thumb of a seeded recipe even when optimization is on", async () => {
    vi.stubEnv("CLOUDINARY_OPTIMIZE_RECIPE_IMAGE", "true");

    const res = await request(app).get(`/recipes/${fullRecipeId}`);

    expect(res.body.thumb).toBe("https://example.com/full.jpg");
  });

  it("responds 404 when the recipe does not exist", async () => {
    const res = await request(app).get(`/recipes/${MISSING_ID}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Recipe not found" });
  });

  it("responds 400 for a malformed id without querying the database", async () => {
    const findUnique = vi.spyOn(prisma.recipe, "findUnique");

    const res = await request(app).get("/recipes/not-an-id");

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation failed");
    expect(res.body.details).toHaveProperty("id");
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("responds 500 when Prisma fails", async () => {
    vi.spyOn(prisma.recipe, "findUnique").mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Can't reach database server", {
        code: "P1001",
        clientVersion: Prisma.prismaVersion.client,
      }),
    );

    const res = await request(app).get(`/recipes/${fullRecipeId}`);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});
