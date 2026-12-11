import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type {
  CurrentUser,
  UserDetails,
  UserPublicProfile,
} from "../validators/usersValidator.ts";

import createHttpError from "http-errors";

import {
  USER_NOT_FOUND_MESSAGE,
  SELF_FOLLOW_MESSAGE,
  FOLLOW_ALREADY_EXISTS_MESSAGE,
  FOLLOW_NOT_FOUND_MESSAGE,
} from "../constants/users.ts";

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

export const followUser = async (
  followerId: string,
  followingId: string,
) => {
  if (followerId === followingId) {
    throw createHttpError(400, SELF_FOLLOW_MESSAGE);
  }

  const user = await prisma.user.findUnique({
    where: { id: followingId },
    select: { id: true },
  });

  if (!user) {
    throw createHttpError(404, USER_NOT_FOUND_MESSAGE);
  }

  try {
    await prisma.follow.create({
      data: { followerId, followingId },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw createHttpError(409, FOLLOW_ALREADY_EXISTS_MESSAGE);
    }

    throw error;
  }
};

export const unfollowUser = async (
  followerId: string,
  followingId: string,
) => {
  const { count } = await prisma.follow.deleteMany({
    where: { followerId, followingId },
  });

  if (count === 0) {
    throw createHttpError(404, FOLLOW_NOT_FOUND_MESSAGE);
  }
};
