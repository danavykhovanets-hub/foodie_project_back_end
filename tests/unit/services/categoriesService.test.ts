import { beforeEach, describe, expect, it, vi } from "vitest";

// Hoist Prisma mock before importing the service module.
const { findManyMock } = vi.hoisted(() => ({
    findManyMock: vi.fn(),
}));

vi.mock("../../../prisma/client.ts", () => ({
    default: {
        category: {
            findMany: findManyMock,
        },
    },
}));

const { getCategories } =
    await import("../../../src/services/categoriesService.ts");

const TEST_CATEGORIES = [
    {
        id: "6462a6cd4c3d0ddd28897f8e",
        name: "Beef",
        image: "https://res.cloudinary.com/demo/image/upload/v1/foodies/categories/beef.jpg",
        imagePublicId: "foodies/categories/beef",
    },
    {
        id: "6462a6cd4c3d0ddd28897f8a",
        name: "Seafood",
        image: null,
        imagePublicId: null,
    },
];

describe("Categories service: get categories", () => {
    beforeEach(() => {
        findManyMock.mockReset();
    });

    // Verify returned category records match mock data.
    it("returns all categories with id, name, image and imagePublicId", async () => {
        findManyMock.mockResolvedValue(TEST_CATEGORIES);

        const result = await getCategories();

        expect(result).toEqual(TEST_CATEGORIES);
    });

    // Verify empty result handling.
    it("returns an empty array when there are no categories", async () => {
        findManyMock.mockResolvedValue([]);

        expect(await getCategories()).toEqual([]);
    });

    // Verify expected select fields and ascending sort order.
    it("selects required fields and orders categories by name ascending", async () => {
        findManyMock.mockResolvedValue([]);

        await getCategories();

        expect(findManyMock).toHaveBeenCalledWith({
            select: {
                id: true,
                name: true,
                image: true,
                imagePublicId: true,
            },
            orderBy: { name: "asc" },
        });
    });

    // Verify HTTP 500 error propagation on database failure.
    it("throws 500 when the database query fails", async () => {
        findManyMock.mockRejectedValue(new Error("Database error"));

        await expect(getCategories()).rejects.toMatchObject({
            status: 500,
            message: "Failed to retrieve categories",
        });
    });
});
