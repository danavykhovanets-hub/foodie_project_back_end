import { describe, expect, it } from "vitest";

import {
  popularRecipesQuerySchema,
  recipeIdParamsSchema,
  recipesQuerySchema,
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
        page: "",
        limit: "",
      }),
    ).toEqual({ page: 1, limit: 12 });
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
