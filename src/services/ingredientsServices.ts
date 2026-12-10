import createHttpError from "http-errors";
import prisma from "../../prisma/client.ts";

export const getAllIngredients = async () => {
  try {
    return await prisma.ingredient.findMany({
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
  } catch (error) {
    throw createHttpError(500, "Failed to retrieve ingredients", {
      cause: error,
    });
  }
};
