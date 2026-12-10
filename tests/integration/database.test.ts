// Example: tests that talk to the TEST database through Prisma.
// Prepare it first with: npm run test:db
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../../prisma/client.ts";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("Test database", () => {
  it("tests run against TEST_DATABASE_URL, not the dev database", () => {
    expect(process.env.DATABASE_URL).toBe(process.env.TEST_DATABASE_URL);
  });

  it("contains the seed data", async () => {
    const [categories, areas, ingredients, recipes] = await Promise.all([
      prisma.category.count(),
      prisma.area.count(),
      prisma.ingredient.count(),
      prisma.recipe.count(),
    ]);

    expect(categories).toBe(15);
    expect(areas).toBe(27);
    expect(ingredients).toBe(574);
    expect(recipes).toBeGreaterThanOrEqual(285);
  });

  it("a recipe comes with its category, area and ingredients", async () => {
    const recipe = await prisma.recipe.findUnique({
      where: { id: "6462a8f74c3d0ddd28897fcd" },
      include: { category: true, area: true, ingredients: { include: { ingredient: true } } },
    });

    expect(recipe?.title).toBe("Battenberg Cake");
    expect(recipe?.category.name).toBe("Dessert");
    expect(recipe?.area?.name).toBe("British");
    expect(recipe?.ingredients.length).toBeGreaterThan(0);
  });
});
