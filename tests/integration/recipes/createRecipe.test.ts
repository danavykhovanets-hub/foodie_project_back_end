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
  AREA_NOT_FOUND_MESSAGE,
  CATEGORY_NOT_FOUND_MESSAGE,
  INGREDIENT_NOT_FOUND_MESSAGE,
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
const OWNER_EMAIL = "recipes-create.owner@example.com";
const MISSING_ID = "0".repeat(24);
const SUFFIX = randomUUID();

let ownerId: string;
let categoryId: string;
let areaId: string;
let ingredientIds: [string, string];
let uploadedPublicId: string;

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: OWNER_EMAIL } });
  await Promise.all([
    prisma.ingredient.deleteMany({
      where: { name: { endsWith: SUFFIX } },
    }),
    prisma.category.deleteMany({ where: { name: { endsWith: SUFFIX } } }),
    prisma.area.deleteMany({ where: { name: { endsWith: SUFFIX } } }),
  ]);
};

const countOwnerRecipes = () => prisma.recipe.count({ where: { ownerId } });

const postMultipart = (fields: Record<string, string>) => {
  const req = request(app).post("/recipes");
  for (const [key, value] of Object.entries(fields)) {
    req.field(key, value);
  }
  return req.attach("thumb", PHOTO, "photo.jpg");
};

const validFields = () => ({
  title: "  Borscht  ",
  description: "Beet soup",
  instructions: "Boil the beets",
  time: "90",
  categoryId,
  areaId,
  ingredients: JSON.stringify([
    { id: ingredientIds[0], measure: "2 pcs" },
    { id: ingredientIds[1] },
  ]),
});

describe("POST /recipes", () => {
  beforeAll(async () => {
    await removeTestData();

    const [owner, category, area, first, second] = await Promise.all([
      prisma.user.create({
        data: { name: "Owner", email: OWNER_EMAIL, password: "hashed" },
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
    ]);

    ownerId = owner.id;
    categoryId = category.id;
    areaId = area.id;
    ingredientIds = [first.id, second.id];
  });

  beforeEach(() => {
    authenticatedUser.id = ownerId;
    uploadedPublicId = `foodies/recipes/test-${randomUUID()}`;
    vi.mocked(uploadToCloudinary).mockResolvedValue({
      url: `https://res.cloudinary.com/test/image/upload/${uploadedPublicId}.jpg`,
      publicId: uploadedPublicId,
    });
  });

  afterEach(async () => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    await prisma.recipe.deleteMany({ where: { ownerId } });
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("creates a recipe with a photo and responds with its details", async () => {
    const response = await postMultipart(validFields());

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      title: "Borscht",
      description: "Beet soup",
      thumbPublicId: uploadedPublicId,
      instructions: "Boil the beets",
      time: 90,
      category: { id: categoryId },
      area: { id: areaId },
      owner: { id: ownerId, name: "Owner" },
    });
    expect(response.body.ingredients).toHaveLength(2);
    expect(uploadToCloudinary).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      "recipes",
    );

    const details = await request(app).get(`/recipes/${response.body.id}`);
    expect(response.body).toEqual(details.body);

    const row = await prisma.recipe.findUniqueOrThrow({
      where: { id: response.body.id },
      include: { ingredients: true },
    });
    expect(row.ownerId).toBe(ownerId);
    expect(row.thumbPublicId).toBe(uploadedPublicId);
    expect(row.thumb).toContain(uploadedPublicId);
    expect(
      Object.fromEntries(
        row.ingredients.map(({ ingredientId, measure }) => [
          ingredientId,
          measure,
        ]),
      ),
    ).toEqual({ [ingredientIds[0]]: "2 pcs", [ingredientIds[1]]: null });
  });

  it("creates a recipe from a JSON body with only the required fields", async () => {
    const response = await request(app)
      .post("/recipes")
      .send({
        title: "Toast",
        instructions: "Toast the bread",
        categoryId,
        ingredients: [{ id: ingredientIds[0] }],
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      thumb: null,
      thumbPublicId: null,
      description: null,
      time: null,
      area: null,
      ingredients: [{ id: ingredientIds[0], measure: null }],
    });
    expect(uploadToCloudinary).not.toHaveBeenCalled();
  });

  it("treats null and empty optional fields as not set", async () => {
    const response = await request(app)
      .post("/recipes")
      .send({
        title: "Toast",
        description: null,
        instructions: "Toast the bread",
        time: null,
        categoryId,
        areaId: "",
        ingredients: [{ id: ingredientIds[0], measure: null }],
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      description: null,
      time: null,
      area: null,
      ingredients: [{ id: ingredientIds[0], measure: null }],
    });
  });

  it("responds 401 and uploads nothing when the request is not authenticated", async () => {
    authenticatedUser.id = null;

    const response = await postMultipart(validFields());

    expect(response.status).toBe(401);
    expect(uploadToCloudinary).not.toHaveBeenCalled();
    expect(await countOwnerRecipes()).toBe(0);
  });

  it.each([
    ["title is missing", { title: undefined }, "title"],
    ["ingredients are empty", { ingredients: "[]" }, "ingredients"],
    ["ingredients are not JSON", { ingredients: "not json" }, "ingredients"],
    ["categoryId is invalid", { categoryId: "bad" }, "categoryId"],
    ["time is out of range", { time: "0" }, "time"],
  ])("responds 400 when %s", async (_label, overrides, field) => {
    const fields = Object.fromEntries(
      Object.entries({ ...validFields(), ...overrides }).filter(
        ([, value]) => value !== undefined,
      ),
    ) as Record<string, string>;

    const response = await postMultipart(fields);

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Validation failed");
    expect(response.body.details).toHaveProperty([field]);
    expect(uploadToCloudinary).not.toHaveBeenCalled();
  });

  it("responds 400 when an ingredient repeats", async () => {
    const response = await postMultipart({
      ...validFields(),
      ingredients: JSON.stringify([
        { id: ingredientIds[0] },
        { id: ingredientIds[0], measure: "1 pc" },
      ]),
    });

    expect(response.status).toBe(400);
    expect(response.body.details).toHaveProperty(["ingredients"]);
  });

  it.each([
    [
      "category",
      () => ({ categoryId: MISSING_ID }),
      CATEGORY_NOT_FOUND_MESSAGE,
    ],
    ["area", () => ({ areaId: MISSING_ID }), AREA_NOT_FOUND_MESSAGE],
    [
      "ingredient",
      () => ({
        ingredients: JSON.stringify([
          { id: ingredientIds[0] },
          { id: MISSING_ID },
        ]),
      }),
      `${INGREDIENT_NOT_FOUND_MESSAGE}: ${MISSING_ID}`,
    ],
  ])(
    "responds 400 without uploading when the %s does not exist",
    async (_label, overrides, message) => {
      const response = await postMultipart({
        ...validFields(),
        ...overrides(),
      });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: message });
      expect(uploadToCloudinary).not.toHaveBeenCalled();
      expect(await countOwnerRecipes()).toBe(0);
    },
  );

  it("responds 502 and creates nothing when the Cloudinary upload fails", async () => {
    vi.mocked(uploadToCloudinary).mockRejectedValueOnce(
      createHttpError(502, "Image upload to Cloudinary failed"),
    );

    const response = await postMultipart(validFields());

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      error: "Image upload to Cloudinary failed",
    });
    expect(await countOwnerRecipes()).toBe(0);
  });

  it("responds 500 and removes the uploaded photo when the database fails", async () => {
    vi.spyOn(prisma.recipe, "create").mockRejectedValueOnce(
      new Error("db down"),
    );

    const response = await postMultipart(validFields());

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });
    expect(deleteFromCloudinary).toHaveBeenCalledExactlyOnceWith(
      uploadedPublicId,
    );
    expect(await countOwnerRecipes()).toBe(0);
  });
});
