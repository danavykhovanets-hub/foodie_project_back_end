import { describe, expect, it } from "vitest";

import { RECIPE_FIELD_LIMITS as LIMITS } from "../../../src/constants/recipes.ts";
import {
  createRecipeSchema,
  popularRecipesQuerySchema,
  recipeIdParamsSchema,
  recipesQuerySchema,
  updateRecipeSchema,
  userRecipesQuerySchema,
} from "../../../src/validators/recipesValidator.ts";

describe("recipeIdParamsSchema", () => {
  it.each([
    ["24-hex ObjectId", "6462a8f74c3d0ddd28897fcd"],
    ["cuid", "cmiwhw8fe0000ko24k4ce6t9a"],
    ["uppercase", "6462A8F74C3D0DDD28897FCD"],
  ])("accepts %s", (_label, id) => {
    expect(recipeIdParamsSchema.safeParse({ id }).success).toBe(true);
  });

  it.each([
    ["too short", "abc"],
    ["path traversal", "../x"],
    ["31 chars", "a".repeat(31)],
    ["19 chars", "a".repeat(19)],
    ["non-alphanumeric", "6462a8f74c3d0ddd2889-fcd"],
  ])("rejects %s", (_label, id) => {
    expect(recipeIdParamsSchema.safeParse({ id }).success).toBe(false);
  });
});

describe("recipesQuerySchema", () => {
  const ID = "6462a8f74c3d0ddd28897fcd";

  it("defaults page to 1 and limit to 12", () => {
    expect(recipesQuerySchema.parse({})).toEqual({ page: 1, limit: 12 });
  });

  it("treats empty parameters as absent", () => {
    expect(
      recipesQuerySchema.parse({
        categoryId: "",
        areaId: "",
        ingredientId: "",
        ownerId: "",
        page: "",
        limit: "",
      }),
    ).toEqual({ page: 1, limit: 12 });
  });

  it("accepts ownerId filter", () => {
    expect(
      recipesQuerySchema.parse({ ownerId: ID, page: "2", limit: "5" }),
    ).toEqual({ ownerId: ID, page: 2, limit: 5 });
  });

  it("coerces numeric strings and keeps id filters", () => {
    expect(
      recipesQuerySchema.parse({ categoryId: ID, page: "2", limit: "5" }),
    ).toEqual({ categoryId: ID, page: 2, limit: 5 });
  });

  it.each([
    ["page", "1"],
    ["page", "10000"],
    ["limit", "1"],
    ["limit", "12"],
  ])("accepts %s=%s", (field, value) => {
    expect(recipesQuerySchema.safeParse({ [field]: value }).success).toBe(true);
  });

  it.each([
    ["page", "0"],
    ["page", "10001"],
    ["page", "1.5"],
    ["page", "abc"],
    ["limit", "0"],
    ["limit", "13"],
    ["page", ["1", "2"]],
    ["categoryId", "bad"],
    ["areaId", "a".repeat(31)],
    ["ingredientId", [ID, ID]],
    ["ownerId", "bad"],
    ["ownerId", [ID, ID]],
  ])("rejects %s=%s", (field, value) => {
    const result = recipesQuerySchema.safeParse({ [field]: value });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual([field]);
  });
});

describe("popularRecipesQuerySchema", () => {
  it.each([
    ["absent", {}],
    ["empty", { limit: "" }],
  ])("defaults limit to 4 when %s", (_label, query) => {
    expect(popularRecipesQuerySchema.parse(query)).toEqual({ limit: 4 });
  });

  it.each(["1", "12"])("accepts limit=%s", (limit) => {
    expect(popularRecipesQuerySchema.parse({ limit })).toEqual({
      limit: Number(limit),
    });
  });

  it.each(["0", "13", "1.5", "abc"])("rejects limit=%s", (limit) => {
    expect(popularRecipesQuerySchema.safeParse({ limit }).success).toBe(false);
  });
});

describe("userRecipesQuerySchema", () => {
  it.each([
    ["absent", {}],
    ["empty", { page: "", limit: "" }],
  ])("defaults to page 1 and limit 9 when %s", (_label, query) => {
    expect(userRecipesQuerySchema.parse(query)).toEqual({ page: 1, limit: 9 });
  });

  it("coerces page and limit and drops search filters", () => {
    expect(
      userRecipesQuerySchema.parse({
        page: "2",
        limit: "12",
        categoryId: "6462a8f74c3d0ddd28897fcd",
      }),
    ).toEqual({ page: 2, limit: 12 });
  });
});

describe("createRecipeSchema", () => {
  const ID = "6462a8f74c3d0ddd28897fcd";
  const OTHER_ID = "6462a8f74c3d0ddd28897fce";

  const valid = {
    title: "Borscht",
    instructions: "Boil the beets",
    categoryId: ID,
    ingredients: [{ id: ID }],
  };

  const issuePaths = (input: unknown) => {
    const result = createRecipeSchema.safeParse(input);
    return result.success
      ? []
      : result.error.issues.map((issue) => issue.path.join("."));
  };

  it("accepts only the required fields", () => {
    expect(createRecipeSchema.parse(valid)).toEqual(valid);
  });

  it("trims strings and coerces time from a multipart string", () => {
    expect(
      createRecipeSchema.parse({
        ...valid,
        title: "  Borscht ",
        description: " Soup ",
        time: "90",
        ingredients: [{ id: ID, measure: " 2 pcs " }],
      }),
    ).toMatchObject({
      title: "Borscht",
      description: "Soup",
      time: 90,
      ingredients: [{ id: ID, measure: "2 pcs" }],
    });
  });

  it("parses ingredients sent as a JSON string", () => {
    expect(
      createRecipeSchema.parse({
        ...valid,
        ingredients: JSON.stringify([{ id: ID, measure: "1 cup" }]),
      }).ingredients,
    ).toEqual([{ id: ID, measure: "1 cup" }]);
  });

  it.each([
    ["empty strings", ""],
    ["blank strings", "   "],
    ["null", null],
  ])("treats %s in optional fields as absent", (_label, blank) => {
    const parsed = createRecipeSchema.parse({
      ...valid,
      description: blank,
      time: blank,
      areaId: blank,
      ingredients: [{ id: ID, measure: blank }],
    });

    expect(parsed).toEqual(valid);
  });

  it.each(["title", "instructions", "categoryId", "ingredients"])(
    "requires %s",
    (field) => {
      const input: Record<string, unknown> = { ...valid };
      delete input[field];

      expect(issuePaths(input)).toContain(field);
    },
  );

  it.each([
    ["title", { title: "   " }, "title"],
    ["title", { title: "a".repeat(LIMITS.TITLE_MAX + 1) }, "title"],
    [
      "description",
      { description: "a".repeat(LIMITS.DESCRIPTION_MAX + 1) },
      "description",
    ],
    [
      "instructions",
      { instructions: "a".repeat(LIMITS.INSTRUCTIONS_MAX + 1) },
      "instructions",
    ],
    ["time", { time: LIMITS.TIME_MIN - 1 }, "time"],
    ["time", { time: LIMITS.TIME_MAX + 1 }, "time"],
    ["time", { time: "1.5" }, "time"],
    ["time", { time: "abc" }, "time"],
    ["areaId", { areaId: "bad" }, "areaId"],
    ["ingredients", { ingredients: [] }, "ingredients"],
    ["ingredients", { ingredients: "not json" }, "ingredients"],
    [
      "ingredients",
      {
        ingredients: Array.from({ length: LIMITS.INGREDIENTS_MAX + 1 }, () => ({
          id: ID,
        })),
      },
      "ingredients",
    ],
    ["ingredients", { ingredients: [{ id: ID }, { id: ID }] }, "ingredients"],
    ["ingredients", { ingredients: [{ id: "bad" }] }, "ingredients.0.id"],
    [
      "ingredients",
      {
        ingredients: [{ id: ID, measure: "a".repeat(LIMITS.MEASURE_MAX + 1) }],
      },
      "ingredients.0.measure",
    ],
  ])("rejects invalid %s", (_field, overrides, path) => {
    expect(issuePaths({ ...valid, ...overrides })).toContain(path);
  });

  it("accepts values at the limits", () => {
    const result = createRecipeSchema.safeParse({
      ...valid,
      title: "a".repeat(LIMITS.TITLE_MAX),
      description: "a".repeat(LIMITS.DESCRIPTION_MAX),
      instructions: "a".repeat(LIMITS.INSTRUCTIONS_MAX),
      time: LIMITS.TIME_MAX,
      ingredients: [
        { id: ID, measure: "a".repeat(LIMITS.MEASURE_MAX) },
        { id: OTHER_ID },
      ],
    });

    expect(result.success).toBe(true);
  });
});

describe("updateRecipeSchema", () => {
  const ID = "6462a8f74c3d0ddd28897fcd";

  const definedEntries = (input: unknown) =>
    Object.fromEntries(
      Object.entries(updateRecipeSchema.parse(input)).filter(
        ([, value]) => value !== undefined,
      ),
    );

  const issuePaths = (input: unknown) => {
    const result = updateRecipeSchema.safeParse(input);
    return result.success
      ? []
      : result.error.issues.map((issue) => issue.path.join("."));
  };

  it.each([
    ["an empty object", {}],
    ["a missing body", undefined],
  ])("accepts %s as no changes", (_label, input) => {
    expect(definedEntries(input)).toEqual({});
  });

  it("applies the create rules to the fields that are sent", () => {
    expect(
      definedEntries({
        title: "  Borscht ",
        time: "90",
        ingredients: JSON.stringify([{ id: ID, measure: " 2 pcs " }]),
      }),
    ).toEqual({
      title: "Borscht",
      time: 90,
      ingredients: [{ id: ID, measure: "2 pcs" }],
    });
  });

  it.each([
    ["null", null],
    ["empty strings", ""],
    ["blank strings", "   "],
  ])("clears nullable fields and the photo with %s", (_label, blank) => {
    expect(
      definedEntries({
        description: blank,
        time: blank,
        areaId: blank,
        thumb: blank,
      }),
    ).toEqual({ description: null, time: null, areaId: null, thumb: null });
  });

  it("ignores the current photo URL sent as thumb", () => {
    expect(
      definedEntries({ title: "Borscht", thumb: "https://old.jpg" }),
    ).toEqual({ title: "Borscht" });
  });

  it.each([
    ...["title", "instructions", "categoryId", "ingredients"].flatMap(
      (field) => [
        [field, { [field]: null }],
        [field, { [field]: "" }],
      ],
    ),
    ["ingredients", { ingredients: [] }],
    ["time", { time: LIMITS.TIME_MIN - 1 }],
    ["title", { title: "a".repeat(LIMITS.TITLE_MAX + 1) }],
    ["areaId", { areaId: "bad" }],
    ["thumb", { thumb: 1 }],
  ] as [string, Record<string, unknown>][])(
    "rejects invalid %s %j",
    (field, input) => {
      expect(issuePaths(input)).toContain(field);
    },
  );
});
