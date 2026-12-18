import createHttpError from "http-errors";
import prisma from "../../prisma/client.ts";

export const getAllAreas = async () => {
  try {
    return await prisma.area.findMany({
      select: {
        id: true,
        name: true,
      },
      orderBy: {
        name: "asc",
      },
    });
  } catch (error) {
    throw createHttpError(500, "Failed to retrieve areas", {
      cause: error,
    });
  }
};
