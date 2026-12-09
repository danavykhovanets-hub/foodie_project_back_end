import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type { CurrentUser } from "../validators/usersValidator.ts";

const currentUserSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  _count: {
    select: {
      recipes: true,
      favorites: true,
      followers: true,
      following: true,
    },
  },
} satisfies Prisma.UserSelect;

export const getCurrentUser = async (
  id: string,
): Promise<CurrentUser | null> => {
  const user = await prisma.user.findUnique({
    where: { id },
    select: currentUserSelect,
  });

  if (!user) return null;

  const { _count: counts, ...profile } = user;

  return {
    ...profile,
    recipesCount: counts.recipes,
    favoritesCount: counts.favorites,
    followersCount: counts.followers,
    followingCount: counts.following,
  };
};
