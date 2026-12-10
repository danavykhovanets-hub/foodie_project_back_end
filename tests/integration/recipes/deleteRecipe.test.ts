import { randomUUID } from "node:crypto";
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
import { UNAUTHORIZED_MESSAGE } from "../../../src/constants/auth.ts";
import {
  RECIPE_FORBIDDEN_MESSAGE,
  RECIPE_NOT_FOUND_MESSAGE,
} from "../../../src/constants/recipes.ts";
import { deleteFromCloudinary } from "../../../src/services/cloudinary.ts";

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

vi.mock("../../../src/services/cloudinary.ts", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../src/services/cloudinary.ts")
  >()),
  deleteFromCloudinary: vi.fn().mockResolvedValue(undefined),
}));

const OWNER_EMAIL = "recipes-delete.owner@example.com";
const STRANGER_EMAIL = "recipes-delete.stranger@example.com";
const TEST_EMAILS = [OWNER_EMAIL, STRANGER_EMAIL];
const MISSING_ID = "0".repeat(24);

let ownerId: string;
let strangerId: string;
let categoryId: string;
let ingredientId: string;

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
};

const createRecipe = (
  thumbPublicId: string | null = null,
  previewPublicId: string | null = null,
) =>
  prisma.recipe.create({
    data: {
      title: "Recipe to delete",
      instructions: "Cook it",
      thumb: thumbPublicId ? "https://example.com/del.jpg" : null,
      thumbPublicId,
      previewPublicId,
      ownerId,
      categoryId,
      ingredients: { create: [{ ingredientId, measure: "1 cup" }] },
    },
  });

describe("DELETE /recipes/:id", () => {
  beforeAll(async () => {
    await removeTestData();

    const [owner, stranger, category, ingredient] = await Promise.all([
      prisma.user.create({
        data: { name: "Owner", email: OWNER_EMAIL, password: "hashed" },
      }),
      prisma.user.create({
        data: { name: "Stranger", email: STRANGER_EMAIL, password: "hashed" },
      }),
      prisma.category.findFirstOrThrow({ select: { id: true } }),
      prisma.ingredient.findFirstOrThrow({ select: { id: true } }),
    ]);

    ownerId = owner.id;
    strangerId = stranger.id;
    categoryId = category.id;
    ingredientId = ingredient.id;
  });

  beforeEach(() => {
    authenticatedUser.id = ownerId;
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("deletes the owner's recipe with its ingredients, favorites and photo", async () => {
    const publicId = `foodies/recipes/del-${randomUUID()}`;
    const recipe = await createRecipe(publicId);
    await prisma.favorite.create({
      data: { userId: strangerId, recipeId: recipe.id },
    });

    const response = await request(app).delete(`/recipes/${recipe.id}`);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");

    const [recipeRow, ingredientsCount, favoritesCount] = await Promise.all([
      prisma.recipe.findUnique({ where: { id: recipe.id } }),
      prisma.recipeIngredient.count({ where: { recipeId: recipe.id } }),
      prisma.favorite.count({ where: { recipeId: recipe.id } }),
    ]);
    expect(recipeRow).toBeNull();
    expect(ingredientsCount).toBe(0);
    expect(favoritesCount).toBe(0);
    expect(deleteFromCloudinary).toHaveBeenCalledExactlyOnceWith(publicId);
  });

  it("deletes the separately uploaded preview for a legacy recipe", async () => {
    const thumbPublicId = `foodies/recipes/thumb-${randomUUID()}`;
    const previewPublicId = `foodies/recipes/preview-${randomUUID()}`;
    const recipe = await createRecipe(thumbPublicId, previewPublicId);

    await request(app).delete(`/recipes/${recipe.id}`).expect(204);

    expect(deleteFromCloudinary).toHaveBeenCalledTimes(2);
    expect(deleteFromCloudinary).toHaveBeenCalledWith(thumbPublicId);
    expect(deleteFromCloudinary).toHaveBeenCalledWith(previewPublicId);
  });

  it("deletes a recipe without a Cloudinary photo", async () => {
    const recipe = await createRecipe();

    const response = await request(app).delete(`/recipes/${recipe.id}`);

    expect(response.status).toBe(204);
    expect(
      await prisma.recipe.findUnique({ where: { id: recipe.id } }),
    ).toBeNull();
    expect(deleteFromCloudinary).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("responds 400 for an invalid recipe id", async () => {
    const response = await request(app).delete("/recipes/bad");

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Validation failed");
  });

  it("responds 404 when the recipe does not exist", async () => {
    const response = await request(app).delete(`/recipes/${MISSING_ID}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: RECIPE_NOT_FOUND_MESSAGE });
    expect(deleteFromCloudinary).not.toHaveBeenCalled();
  });

  it("responds 403 and keeps the recipe when it belongs to another user", async () => {
    const recipe = await createRecipe(`foodies/recipes/del-${randomUUID()}`);
    authenticatedUser.id = strangerId;

    const response = await request(app).delete(`/recipes/${recipe.id}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: RECIPE_FORBIDDEN_MESSAGE });
    expect(
      await prisma.recipe.findUnique({ where: { id: recipe.id } }),
    ).not.toBeNull();
    expect(deleteFromCloudinary).not.toHaveBeenCalled();
  });

  it("responds 401 when the request is not authenticated", async () => {
    const recipe = await createRecipe();
    authenticatedUser.id = null;

    const response = await request(app).delete(`/recipes/${recipe.id}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: UNAUTHORIZED_MESSAGE });
    expect(
      await prisma.recipe.findUnique({ where: { id: recipe.id } }),
    ).not.toBeNull();
  });

  it("responds 500 and keeps the photo when the database fails", async () => {
    const recipe = await createRecipe(`foodies/recipes/del-${randomUUID()}`);
    vi.spyOn(prisma.recipe, "delete").mockRejectedValueOnce(
      new Error("db down"),
    );

    const response = await request(app).delete(`/recipes/${recipe.id}`);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });
    expect(deleteFromCloudinary).not.toHaveBeenCalled();
  });
});
