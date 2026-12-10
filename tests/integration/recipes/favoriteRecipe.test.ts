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
  FAVORITE_ALREADY_EXISTS_MESSAGE,
  FAVORITE_NOT_FOUND_MESSAGE,
  RECIPE_NOT_FOUND_MESSAGE,
} from "../../../src/constants/recipes.ts";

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

const USER_EMAIL = "recipes-favorite.user@example.com";
const MISSING_ID = "0".repeat(24);

let userId: string;
let recipeId: string;

const favoritesCount = () =>
  prisma.favorite.count({ where: { userId, recipeId } });

describe("POST / DELETE /recipes/:id/favorite", () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: USER_EMAIL } });

    const [user, category] = await Promise.all([
      prisma.user.create({
        data: { name: "Favorite User", email: USER_EMAIL, password: "hashed" },
      }),
      prisma.category.findFirstOrThrow({ select: { id: true } }),
    ]);
    userId = user.id;

    const recipe = await prisma.recipe.create({
      data: {
        title: "Recipe to favorite",
        instructions: "Cook it",
        ownerId: userId,
        categoryId: category.id,
      },
    });
    recipeId = recipe.id;
  });

  beforeEach(async () => {
    authenticatedUser.id = userId;
    await prisma.favorite.deleteMany({ where: { userId } });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: USER_EMAIL } });
    await prisma.$disconnect();
  });

  describe("POST", () => {
    it("adds the recipe to favorites", async () => {
      const response = await request(app).post(
        `/recipes/${recipeId}/favorite`,
      );

      expect(response.status).toBe(201);
      expect(response.body).toEqual({ recipeId });
      expect(await favoritesCount()).toBe(1);
    });

    it("responds 409 when the recipe is already in favorites", async () => {
      await prisma.favorite.create({ data: { userId, recipeId } });

      const response = await request(app).post(
        `/recipes/${recipeId}/favorite`,
      );

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: FAVORITE_ALREADY_EXISTS_MESSAGE,
      });
      expect(await favoritesCount()).toBe(1);
    });

    it("responds 404 when the recipe does not exist", async () => {
      const response = await request(app).post(
        `/recipes/${MISSING_ID}/favorite`,
      );

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: RECIPE_NOT_FOUND_MESSAGE });
    });

    it("responds 500 when the database fails", async () => {
      vi.spyOn(prisma.favorite, "create").mockRejectedValueOnce(
        new Error("db down"),
      );

      const response = await request(app).post(
        `/recipes/${recipeId}/favorite`,
      );

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ error: "Internal server error" });
    });
  });

  describe("DELETE", () => {
    it("removes the recipe from favorites", async () => {
      await prisma.favorite.create({ data: { userId, recipeId } });

      const response = await request(app).delete(
        `/recipes/${recipeId}/favorite`,
      );

      expect(response.status).toBe(204);
      expect(response.text).toBe("");
      expect(await favoritesCount()).toBe(0);
    });

    it("responds 404 when the recipe is not in favorites", async () => {
      const response = await request(app).delete(
        `/recipes/${recipeId}/favorite`,
      );

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: FAVORITE_NOT_FOUND_MESSAGE });
    });

    it("responds 404 when the recipe does not exist", async () => {
      const response = await request(app).delete(
        `/recipes/${MISSING_ID}/favorite`,
      );

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: RECIPE_NOT_FOUND_MESSAGE });
    });
  });

  describe.each(["post", "delete"] as const)("%s validation", (method) => {
    it("responds 400 for an invalid recipe id", async () => {
      const response = await request(app)[method]("/recipes/bad/favorite");

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Validation failed");
    });

    it("responds 401 when the request is not authenticated", async () => {
      authenticatedUser.id = null;

      const response = await request(app)[method](
        `/recipes/${recipeId}/favorite`,
      );

      expect(response.status).toBe(401);
      expect(response.body).toEqual({ error: UNAUTHORIZED_MESSAGE });
    });
  });
});
