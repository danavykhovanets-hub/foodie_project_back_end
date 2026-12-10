import { describe, expect, it } from "vitest";

import { recipeIdParamsSchema } from "../../../src/validators/recipesValidator.ts";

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
