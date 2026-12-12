import createHttpError from "http-errors";
import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { Category } from "../validators/categoriesValidator.ts";

const categorySelect = {
    id: true,
    name: true,
    image: true,
    imagePublicId: true,
} satisfies Prisma.CategorySelect;

export const getCategories = async (): Promise<Category[]> => {
    try {
        return await prisma.category.findMany({
            select: categorySelect,
            orderBy: { name: "asc" },
        });
    } catch (error) {
        throw createHttpError(500, "Failed to retrieve categories", {
            cause: error,
        });
    }
};
