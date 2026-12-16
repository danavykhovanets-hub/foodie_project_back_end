import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCategories } from "../../../src/controllers/categoriesController.ts";
import * as categoriesService from "../../../src/services/categoriesService.ts";
import { showRequestInfoLog } from "../../../src/utils/loggers.ts";

// Mock service and logger dependencies for isolated controller unit testing.
vi.mock("../../../src/services/categoriesService.ts", () => ({
    getCategories: vi.fn(),
}));

vi.mock("../../../src/utils/loggers.ts", () => ({
    showRequestInfoLog: vi.fn(),
}));

const getCategoriesMock = vi.mocked(categoriesService.getCategories);

const TEST_CATEGORIES = [
    {
        id: "6462a6cd4c3d0ddd28897f8e",
        name: "Beef",
        description:
            "Discover the rich depth of beef, where slow-cooked tenderness and bold flavors turn every meal into a hearty celebration.",
        image: "https://res.cloudinary.com/demo/image/upload/v1/foodies/categories/beef.jpg",
        imagePublicId: "foodies/categories/beef",
    },
];

const req = {} as Request;
const json = vi.fn();
const status = vi.fn(() => ({ json }));
const res = { status, json } as unknown as Response;

describe("Categories controller: get categories", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    // Verify HTTP 200 response payload and info log metadata.
    it("responds 200 with the categories and logs it as info", async () => {
        getCategoriesMock.mockResolvedValue(TEST_CATEGORIES);

        await getCategories(req, res);

        expect(getCategoriesMock).toHaveBeenCalledWith();
        expect(status).toHaveBeenCalledWith(200);
        expect(json).toHaveBeenCalledWith(TEST_CATEGORIES);
        expect(showRequestInfoLog).toHaveBeenCalledWith(
            "Categories fetched",
            req,
            { count: TEST_CATEGORIES.length },
        );
    });

    // Verify service errors propagate without sending response or success log.
    it("passes service errors on to the error handler", async () => {
      getCategoriesMock.mockRejectedValue(new Error("Database error"));

      await expect(getCategories(req, res)).rejects.toThrow("Database error");
      expect(json).not.toHaveBeenCalled();
      expect(showRequestInfoLog).not.toHaveBeenCalled();
    });
});
