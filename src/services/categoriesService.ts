import prisma from "../../prisma/client.ts";

export const getCategories = async () => {
  return prisma.category.findMany({
    select: {
      id: true,
      name: true,
      image: true,
      imagePublicId: true,
    },
    orderBy: { name: "asc" },
  });
};
