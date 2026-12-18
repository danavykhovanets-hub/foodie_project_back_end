import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAllAreas } from "../../../src/services/areasServices.ts";

const { findManyMock } = vi.hoisted(() => ({
  findManyMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    area: {
      findMany: findManyMock,
    },
  },
}));

const TEST_AREAS = [
  { id: "area-1", name: "British" },
  { id: "area-2", name: "Italian" },
];

describe("getAllAreas", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return all areas", async () => {
    findManyMock.mockResolvedValue(TEST_AREAS);

    const result = await getAllAreas();

    expect(result).toEqual(TEST_AREAS);

    expect(findManyMock).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
      },
      orderBy: {
        name: "asc",
      },
    });
  });

  it("should return an empty array when no areas exist", async () => {
    findManyMock.mockResolvedValue([]);

    const result = await getAllAreas();

    expect(result).toEqual([]);
  });

  it("should throw 500 when the database query fails", async () => {
    findManyMock.mockRejectedValue(new Error("Database error"));

    await expect(getAllAreas()).rejects.toMatchObject({
      status: 500,
      message: "Failed to retrieve areas",
    });
  });
});
