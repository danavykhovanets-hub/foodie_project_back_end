import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();

vi.mock("../../../prisma/client.ts", () => ({
  default: { recipe: { findUnique: (...args: unknown[]) => findUnique(...args) } },
}));

const { getRecipeById } = await import("../../../src/services/recipesService.ts");

const ID = "6462a8f74c3d0ddd28897fcd";

const dbRecipe = {
  id: ID,
  title: "Battenberg Cake",
  description: "A light sponge cake",
  instructions: "Bake it",
  thumb: "https://example.com/thumb.jpg",
  thumbPublicId: null,
  time: 60,
  category: { id: "c1c1c1c1c1c1c1c1c1c1c1c1", name: "Dessert" },
  area: { id: "a1a1a1a1a1a1a1a1a1a1a1a1", name: "British" },
  owner: { id: "u1u1u1u1u1u1u1u1u1u1u1u1", name: "Chef", avatar: null },
  ingredients: [
    {
      measure: "175g",
      ingredient: { id: "i1", name: "Butter", img: "https://example.com/b.png" },
    },
    { measure: null, ingredient: { id: "i2", name: "Salt", img: null } },
  ],
};

describe("recipesService.getRecipeById", () => {
  beforeEach(() => {
    findUnique.mockReset();
  });

  it("flattens ingredients into { id, name, img, measure }", async () => {
    findUnique.mockResolvedValue(dbRecipe);

    const result = await getRecipeById(ID);

    expect(result).toEqual({
      ...dbRecipe,
      ingredients: [
        { id: "i1", name: "Butter", img: "https://example.com/b.png", measure: "175g" },
        { id: "i2", name: "Salt", img: null, measure: null },
      ],
    });
  });

  it("keeps area null when the recipe has no area", async () => {
    findUnique.mockResolvedValue({ ...dbRecipe, area: null });

    const result = await getRecipeById(ID);

    expect(result?.area).toBeNull();
  });

  it("returns null when the recipe does not exist", async () => {
    findUnique.mockResolvedValue(null);

    expect(await getRecipeById(ID)).toBeNull();
  });

  it("queries by id and never selects owner email or password", async () => {
    findUnique.mockResolvedValue(null);

    await getRecipeById(ID);

    const args = findUnique.mock.calls[0][0];
    expect(args.where).toEqual({ id: ID });
    expect(args.select.owner).toEqual({
      select: { id: true, name: true, avatar: true },
    });
  });
});
