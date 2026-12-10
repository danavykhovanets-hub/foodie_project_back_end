import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type {
  CurrentUser,
  UserDetails,
  UserPublicProfile,
} from "../validators/usersValidator.ts";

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

const userDetailsSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  _count: {
    select: {
      recipes: true,
      followers: true,
    },
  },
} satisfies Prisma.UserSelect;

export const getUserById = async (id: string): Promise<UserDetails | null> => {
  const user = await prisma.user.findUnique({
    where: { id },
    select: userDetailsSelect,
  });

  if (!user) return null;

  const { _count: counts, ...profile } = user;

  return {
    ...profile,
    recipesCount: counts.recipes,
    followersCount: counts.followers,
  };
};

const userPublicProfileSelect = {
  id: true,
  name: true,
  avatar: true,
} satisfies Prisma.UserSelect;

export const getFollowers = async (
  userId: string,
): Promise<UserPublicProfile[]> => {
  const follows = await prisma.follow.findMany({
    where: { followingId: userId },
    select: { follower: { select: userPublicProfileSelect } },
    orderBy: { createdAt: "desc" },
  });

  return follows.map(({ follower }) => follower);
};

export const getFollowing = async (
  userId: string,
): Promise<UserPublicProfile[]> => {
  const follows = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { following: { select: userPublicProfileSelect } },
    orderBy: { createdAt: "desc" },
  });

  return follows.map(({ following }) => following);
};
