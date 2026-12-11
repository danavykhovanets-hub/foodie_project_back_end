import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getIngredients } from "../../../src/controllers/ingredientsController.ts";
import * as ingredientsService from "../../../src/services/ingredientsServices.ts";
import { showRequestInfoLog } from "../../../src/utils/loggers.ts";

vi.mock("../../../src/services/ingredientsServices.ts", () => ({
  getAllIngredients: vi.fn(),
}));

vi.mock("../../../src/utils/loggers.ts", () => ({
  showRequestInfoLog: vi.fn(),
}));

const getAllIngredientsMock = vi.mocked(ingredientsService.getAllIngredients);

const TEST_INGREDIENTS = [
  {
    id: "ingredient-1",
    name: "Apple",
    description: "A sweet fruit",
    img: "https://example.com/apple.png",
  },
  {
    id: "ingredient-2",
    name: "Carrot",
    description: null,
    img: null,
  },
];
const req = {} as Request;

const res = {
  status: vi.fn().mockReturnThis(),
  json: vi.fn(),
} as unknown as Response;

describe("Ingredients controller: get ingredients", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("responds with all ingredients and logs it as info", async () => {
    getAllIngredientsMock.mockResolvedValue(TEST_INGREDIENTS);

    await getIngredients(req, res);

    expect(getAllIngredientsMock).toHaveBeenCalledWith();

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith(TEST_INGREDIENTS);

    expect(showRequestInfoLog).toHaveBeenCalledWith(
      "Ingredients retrieved successfully.",
      req,
      { count: TEST_INGREDIENTS.length }
    );
  });

  it("responds with an empty array when no ingredients exist", async () => {
    getAllIngredientsMock.mockResolvedValue([]);

    await getIngredients(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith([]);

    expect(showRequestInfoLog).toHaveBeenCalledWith(
      "Ingredients retrieved successfully.",
      req,
      { count: 0 }
    );
  });

  it("passes database errors on to the error handler", async () => {
    getAllIngredientsMock.mockRejectedValue(new Error("Database error"));

    await expect(getIngredients(req, res)).rejects.toThrow("Database error");

    expect(res.status).not.toHaveBeenCalled();

    expect(res.json).not.toHaveBeenCalled();

    expect(showRequestInfoLog).not.toHaveBeenCalled();
  });
});
