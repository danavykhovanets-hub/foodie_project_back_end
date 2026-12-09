import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import app from "../../src/app.ts";
import * as recipesService from "../../src/services/recipesService.ts";
import type { RecipeDetails } from "../../src/validators/recipesValidator.ts";

vi.mock("../../src/services/recipesService.ts", () => ({
  getRecipeById: vi.fn(),
}));

const getRecipeByIdMock = vi.mocked(recipesService.getRecipeById);

const ID = "6462a8f74c3d0ddd28897fcd";

const recipe: RecipeDetails = {
  id: ID,
  title: "Battenberg Cake",
  description: null,
  instructions: "Bake it",
  thumb: "https://example.com/thumb.jpg",
  time: 60,
  category: { id: "c1c1c1c1c1c1c1c1c1c1c1c1", name: "Dessert" },
  area: null,
  owner: { id: "u1u1u1u1u1u1u1u1u1u1u1u1", name: "Chef", avatar: null },
  ingredients: [{ id: "i1", name: "Butter", img: null, measure: "175g" }],
};

describe("GET /recipes/:id", () => {
  beforeEach(() => {
    getRecipeByIdMock.mockReset();
  });

  it("responds 200 with the recipe object without a wrapper", async () => {
    getRecipeByIdMock.mockResolvedValue(recipe);

    const res = await request(app).get(`/recipes/${ID}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(recipe);
    expect(getRecipeByIdMock).toHaveBeenCalledWith(ID);
  });

  it("responds 400 for a malformed id without hitting the service", async () => {
    const res = await request(app).get("/recipes/not-an-id");

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation failed");
    expect(res.body.details).toHaveProperty("id");
    expect(getRecipeByIdMock).not.toHaveBeenCalled();
  });

  it("responds 404 when the recipe does not exist", async () => {
    getRecipeByIdMock.mockResolvedValue(null);

    const res = await request(app).get(`/recipes/${ID}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Recipe not found" });
  });

  it("responds 500 when the service fails unexpectedly", async () => {
    getRecipeByIdMock.mockRejectedValue(new Error("db down"));

    const res = await request(app).get(`/recipes/${ID}`);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});
