import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextFunction, Request, Response } from "express";
import createHttpError from "http-errors";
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
import {
  INGREDIENT_NOT_FOUND_MESSAGE,
  NOTHING_TO_UPDATE_MESSAGE,
  RECIPE_FORBIDDEN_MESSAGE,
  RECIPE_NOT_FOUND_MESSAGE,
} from "../../../src/constants/recipes.ts";
import {
  deleteFromCloudinary,
  uploadToCloudinary,
} from "../../../src/services/cloudinary.ts";

const { authenticatedUser } = vi.hoisted(() => ({
  authenticatedUser: { id: null as string | null },
}));

vi.mock("../../../src/middleware/authenticate.ts", async () => {
  const { default: createError } = await import("http-errors");
  const { UNAUTHORIZED_MESSAGE: message } =
    await import("../../../src/constants/auth.ts");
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
  uploadToCloudinary: vi.fn(),
  deleteFromCloudinary: vi.fn().mockResolvedValue(undefined),
}));

// A Buffer, not a file path: when supertest streams a file from disk and the
// response comes first (401 before the body is read), it fails with ECONNRESET.
const PHOTO = readFileSync(
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../fixtures/avatar.jpg",
  ),
);
const OWNER_EMAIL = "recipes-update.owner@example.com";
const STRANGER_EMAIL = "recipes-update.stranger@example.com";
const OLD_PUBLIC_ID = "foodies/recipes/old";
const OLD_THUMB = `https://res.cloudinary.com/test/image/upload/${OLD_PUBLIC_ID}.jpg`;
const MISSING_ID = "0".repeat(24);
const SUFFIX = randomUUID();

let ownerId: string;
let strangerId: string;
let categoryId: string;
let areaId: string;
let ingredientIds: [string, string, string];
let recipeId: string;
let strangerRecipeId: string;
let uploadedPublicId: string;

const removeTestData = async () => {
  await prisma.user.deleteMany({
    where: { email: { in: [OWNER_EMAIL, STRANGER_EMAIL] } },
  });
  await Promise.all([
    prisma.ingredient.deleteMany({ where: { name: { endsWith: SUFFIX } } }),
    prisma.category.deleteMany({ where: { name: { endsWith: SUFFIX } } }),
    prisma.area.deleteMany({ where: { name: { endsWith: SUFFIX } } }),
  ]);
};

const createRecipe = (ownerId: string) =>
  prisma.recipe.create({
    data: {
      title: "Borscht",
      description: "Beet soup",
      instructions: "Boil the beets",
      time: 90,
      thumb: OLD_THUMB,
      thumbPublicId: OLD_PUBLIC_ID,
      ownerId,
      categoryId,
      areaId,
      ingredients: {
        create: [
          { ingredientId: ingredientIds[0], measure: "2 pcs" },
          { ingredientId: ingredientIds[1], measure: "1 tsp" },
        ],
      },
    },
  });

const findRecipe = (id: string) =>
  prisma.recipe.findUniqueOrThrow({
    where: { id },
    include: { ingredients: true },
  });

const measuresOf = (
  ingredients: { ingredientId: string; measure: string | null }[],
) =>
  Object.fromEntries(
    ingredients.map(({ ingredientId, measure }) => [ingredientId, measure]),
  );

const patchJson = (body?: object, id = recipeId) => {
  const req = request(app).patch(`/recipes/${id}`);
  return body === undefined ? req : req.send(body);
};

const patchMultipart = (
  fields: Record<string, string> = {},
  id = recipeId,
) => {
  const req = request(app).patch(`/recipes/${id}`);
  for (const [key, value] of Object.entries(fields)) {
    req.field(key, value);
  }
  return req.attach("thumb", PHOTO, "photo.jpg");
};

describe("PATCH /recipes/:id", () => {
  beforeAll(async () => {
    await removeTestData();

    const [owner, stranger, category, area, ...ingredients] =
      await Promise.all([
        prisma.user.create({
          data: { name: "Owner", email: OWNER_EMAIL, password: "hashed" },
        }),
        prisma.user.create({
          data: { name: "Stranger", email: STRANGER_EMAIL, password: "hashed" },
        }),
        prisma.category.create({
          data: {
            name: `Category ${SUFFIX}`,
            description: "Test category description",
          },
        }),
        prisma.area.create({ data: { name: `Area ${SUFFIX}` } }),
        prisma.ingredient.create({ data: { name: `Beet ${SUFFIX}` } }),
        prisma.ingredient.create({ data: { name: `Salt ${SUFFIX}` } }),
        prisma.ingredient.create({ data: { name: `Dill ${SUFFIX}` } }),
      ]);

    ownerId = owner.id;
    strangerId = stranger.id;
    categoryId = category.id;
    areaId = area.id;
    ingredientIds = [ingredients[0].id, ingredients[1].id, ingredients[2].id];
  });

  beforeEach(async () => {
    authenticatedUser.id = ownerId;
    uploadedPublicId = `foodies/recipes/test-${randomUUID()}`;
    vi.mocked(uploadToCloudinary).mockResolvedValue({
      url: `https://res.cloudinary.com/test/image/upload/${uploadedPublicId}.jpg`,
      publicId: uploadedPublicId,
    });

    const [recipe, strangerRecipe] = await Promise.all([
      createRecipe(ownerId),
      createRecipe(strangerId),
    ]);
    recipeId = recipe.id;
    strangerRecipeId = strangerRecipe.id;
  });

  afterEach(async () => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    await prisma.recipe.deleteMany({
      where: { ownerId: { in: [ownerId, strangerId] } },
    });
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("changes only the sent field and responds with the recipe details", async () => {
    const before = await findRecipe(recipeId);

    const response = await patchJson({ title: "  Green borscht " });

    expect(response.status).toBe(200);
    const details = await request(app).get(`/recipes/${recipeId}`);
    expect(response.body).toEqual(details.body);
    expect(response.body.title).toBe("Green borscht");

    const after = await findRecipe(recipeId);
    expect({
      ...after,
      title: before.title,
      updatedAt: before.updatedAt,
    }).toEqual(before);
    expect(uploadToCloudinary).not.toHaveBeenCalled();
    expect(deleteFromCloudinary).not.toHaveBeenCalled();
  });

  it("replaces the ingredient list, including an ingredient that stays", async () => {
    const response = await patchJson({
      ingredients: [
        { id: ingredientIds[0], measure: "3 pcs" },
        { id: ingredientIds[2] },
      ],
    });

    expect(response.status).toBe(200);
    expect(measuresOf((await findRecipe(recipeId)).ingredients)).toEqual({
      [ingredientIds[0]]: "3 pcs",
      [ingredientIds[2]]: null,
    });
  });

  it("replaces the photo and removes the old one after saving", async () => {
    const response = await patchMultipart({ title: "With photo" });

    expect(response.status).toBe(200);
    expect(uploadToCloudinary).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      "recipes",
    );
    expect(deleteFromCloudinary).toHaveBeenCalledExactlyOnceWith(OLD_PUBLIC_ID);

    const row = await findRecipe(recipeId);
    expect(row.title).toBe("With photo");
    expect(row.thumbPublicId).toBe(uploadedPublicId);
    expect(row.thumb).toContain(uploadedPublicId);
  });

  it.each([
    ["an empty JSON body", () => patchJson({})],
    ["no body at all", () => patchJson()],
    ["only the current photo URL", () => patchJson({ thumb: OLD_THUMB })],
  ])("responds 400 Nothing to update for %s", async (_label, send) => {
    const response = await send();

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: NOTHING_TO_UPDATE_MESSAGE });
  });

  it("clears the optional fields sent as null or empty", async () => {
    const response = await patchJson({
      description: null,
      time: "",
      areaId: null,
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      description: null,
      time: null,
      area: null,
    });
    const row = await findRecipe(recipeId);
    expect(row).toMatchObject({ description: null, time: null, areaId: null });
    expect(row.thumbPublicId).toBe(OLD_PUBLIC_ID);
  });

  it("removes the photo when thumb is null", async () => {
    const response = await patchJson({ thumb: null });

    expect(response.status).toBe(200);
    expect(response.body.thumb).toBeNull();
    expect(response.body.thumbPublicId).toBeNull();
    expect(await findRecipe(recipeId)).toMatchObject({
      thumb: null,
      thumbPublicId: null,
    });
    expect(deleteFromCloudinary).toHaveBeenCalledExactlyOnceWith(OLD_PUBLIC_ID);
  });

  it("responds 400 when a new photo comes with an empty thumb", async () => {
    const response = await patchMultipart({ thumb: "" });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Validation failed");
    expect(response.body.details).toHaveProperty(["thumb"]);
    expect(uploadToCloudinary).not.toHaveBeenCalled();
  });

  it("ignores the current photo URL sent along with other fields", async () => {
    const response = await patchJson({ title: "Same photo", thumb: OLD_THUMB });

    expect(response.status).toBe(200);
    expect(await findRecipe(recipeId)).toMatchObject({
      title: "Same photo",
      thumb: OLD_THUMB,
      thumbPublicId: OLD_PUBLIC_ID,
    });
    expect(uploadToCloudinary).not.toHaveBeenCalled();
    expect(deleteFromCloudinary).not.toHaveBeenCalled();
  });

  it("uploads the file when the current photo URL is also sent", async () => {
    const response = await patchMultipart({ thumb: OLD_THUMB });

    expect(response.status).toBe(200);
    expect((await findRecipe(recipeId)).thumbPublicId).toBe(uploadedPublicId);
    expect(deleteFromCloudinary).toHaveBeenCalledExactlyOnceWith(OLD_PUBLIC_ID);
  });

  it.each([
    ["the id is invalid", () => patchJson({ title: "x" }, "bad"), "id"],
    ["title is null", () => patchJson({ title: null }), "title"],
    ["title is empty", () => patchJson({ title: "" }), "title"],
    [
      "ingredients are empty",
      () => patchJson({ ingredients: [] }),
      "ingredients",
    ],
    ["time is out of range", () => patchMultipart({ time: "0" }), "time"],
  ])("responds 400 when %s", async (_label, send, field) => {
    const response = await send();

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Validation failed");
    expect(response.body.details).toHaveProperty([field]);
    expect(uploadToCloudinary).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the recipe does not exist",
      () => MISSING_ID,
      404,
      RECIPE_NOT_FOUND_MESSAGE,
    ],
    [
      "the recipe belongs to another user",
      () => strangerRecipeId,
      403,
      RECIPE_FORBIDDEN_MESSAGE,
    ],
  ])(
    "responds with an error without uploading when %s",
    async (_label, id, status, message) => {
      const response = await patchMultipart({ title: "Stolen" }, id());

      expect(response.status).toBe(status);
      expect(response.body).toEqual({ error: message });
      expect(uploadToCloudinary).not.toHaveBeenCalled();
      expect((await findRecipe(strangerRecipeId)).title).toBe("Borscht");
    },
  );

  it("responds 400 without uploading when an ingredient does not exist", async () => {
    const response = await patchMultipart({
      ingredients: JSON.stringify([{ id: MISSING_ID }]),
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: `${INGREDIENT_NOT_FOUND_MESSAGE}: ${MISSING_ID}`,
    });
    expect(uploadToCloudinary).not.toHaveBeenCalled();
    expect((await findRecipe(recipeId)).ingredients).toHaveLength(2);
  });

  it("responds 401 when the request is not authenticated", async () => {
    authenticatedUser.id = null;

    const response = await patchMultipart({ title: "x" });

    expect(response.status).toBe(401);
    expect(uploadToCloudinary).not.toHaveBeenCalled();
  });

  it("responds 502 and keeps the recipe when the Cloudinary upload fails", async () => {
    vi.mocked(uploadToCloudinary).mockRejectedValueOnce(
      createHttpError(502, "Image upload to Cloudinary failed"),
    );

    const response = await patchMultipart({ title: "x" });

    expect(response.status).toBe(502);
    expect(await findRecipe(recipeId)).toMatchObject({
      title: "Borscht",
      thumbPublicId: OLD_PUBLIC_ID,
    });
    expect(deleteFromCloudinary).not.toHaveBeenCalled();
  });

  it("responds 500, removes the new photo and keeps the old one when the database fails", async () => {
    vi.spyOn(prisma.recipe, "update").mockRejectedValueOnce(
      new Error("db down"),
    );

    const response = await patchMultipart({ title: "x" });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });
    expect(deleteFromCloudinary).toHaveBeenCalledExactlyOnceWith(
      uploadedPublicId,
    );
    expect((await findRecipe(recipeId)).thumbPublicId).toBe(OLD_PUBLIC_ID);
  });
});
