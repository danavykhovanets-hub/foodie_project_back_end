import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAllIngredients } from "../../../src/services/ingredientsServices.ts";

const { findManyMock } = vi.hoisted(() => ({
  findManyMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    ingredient: {
      findMany: findManyMock,
    },
  },
}));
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

describe("getAllIngredients", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return all ingredients", async () => {
    findManyMock.mockResolvedValue(TEST_INGREDIENTS);

    const result = await getAllIngredients();

    expect(result).toEqual(TEST_INGREDIENTS);

    expect(findManyMock).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
        description: true,
        img: true,
      },
      orderBy: {
        name: "asc",
      },
    });
  });

  it("should return an empty array when no ingredients exist", async () => {
    findManyMock.mockResolvedValue([]);

    const result = await getAllIngredients();

    expect(result).toEqual([]);
  });

  it("should throw 500 when the database query fails", async () => {
    const error = new Error("Database error");

    findManyMock.mockRejectedValue(error);

    await expect(getAllIngredients()).rejects.toMatchObject({
      status: 500,
      message: "Failed to retrieve ingredients",
      cause: error,
    });
  });
});
