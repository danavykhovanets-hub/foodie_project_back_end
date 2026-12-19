import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import type {
  CurrentUser,
  UserDetails,
  UserPublicProfile,
  UserConnection,
  UserConnectionsPage,
  UserConnectionsQuery,
} from "../validators/usersValidator.ts";

import { buildPaginationMeta, getSkip } from "../utils/pagination.ts";

import createHttpError from "http-errors";

import {
  USER_NOT_FOUND_MESSAGE,
  SELF_FOLLOW_MESSAGE,
  FOLLOW_ALREADY_EXISTS_MESSAGE,
  FOLLOW_NOT_FOUND_MESSAGE,
} from "../constants/users.ts";

import { uploadToCloudinary, deleteFromCloudinary } from "./cloudinary.ts";

const currentUserSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  favorites: {
    select: { recipeId: true },
    orderBy: [{ createdAt: "desc" }, { recipeId: "desc" }],
  },
  following: {
    select: { followingId: true },
    orderBy: [{ createdAt: "desc" }, { followingId: "desc" }],
  },
  _count: {
    select: {
      recipes: true,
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

  const { _count: counts, favorites, following, ...profile } = user;

  const favoriteIds = favorites.map(({ recipeId }) => recipeId);
  const followingIds = following.map(({ followingId }) => followingId);

  return {
    ...profile,
    recipesCount: counts.recipes,
    favoritesCount: favoriteIds.length,
    followersCount: counts.followers,
    followingCount: counts.following,
    favoriteIds,
    followingIds,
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
  _count: {
    select: {
      recipes: true,
    },
  },
} satisfies Prisma.UserSelect;

const toUserPublicProfile = (user: {
  id: string;
  name: string;
  avatar: string | null;
  _count: { recipes: number };
}): UserPublicProfile => {
  const { _count, ...profile } = user;

  return {
    ...profile,
    recipesCount: _count.recipes,
  };
};

export const getFollowers = async (
  userId: string,
): Promise<UserPublicProfile[]> => {
  const follows = await prisma.follow.findMany({
    where: { followingId: userId },
    select: { follower: { select: userPublicProfileSelect } },
    orderBy: { createdAt: "desc" },
  });

  return follows.map(({ follower }) => toUserPublicProfile(follower));
};

export const getFollowing = async (
  userId: string,
): Promise<UserPublicProfile[]> => {
  const follows = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { following: { select: userPublicProfileSelect } },
    orderBy: { createdAt: "desc" },
  });

  return follows.map(({ following }) => toUserPublicProfile(following));
};

const userConnectionSelect = {
  ...userPublicProfileSelect,
  recipes: {
    select: {
      id: true,
      title: true,
      thumb: true,
      thumbPublicId: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 4,
  },
} satisfies Prisma.UserSelect;

type UserConnectionRow = Prisma.UserGetPayload<{
  select: typeof userConnectionSelect;
}>;

const toUserConnection = ({
  recipes,
  ...profile
}: UserConnectionRow): UserConnection => ({
  ...toUserPublicProfile(profile),
  recentRecipes: recipes,
});

const assertProfileExists = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!user) {
    throw createHttpError(404, USER_NOT_FOUND_MESSAGE);
  }
};

export const getProfileFollowers = async (
  userId: string,
  { page, limit }: UserConnectionsQuery,
): Promise<UserConnectionsPage> => {
  await assertProfileExists(userId);

  const where: Prisma.FollowWhereInput = {
    followingId: userId,
  };

  const [total, follows] = await Promise.all([
    prisma.follow.count({ where }),
    prisma.follow.findMany({
      where,
      select: {
        follower: { select: userConnectionSelect },
      },
      orderBy: [{ createdAt: "desc" }, { followerId: "desc" }],
      skip: getSkip(page, limit),
      take: limit,
    }),
  ]);

  return {
    data: follows.map(({ follower }) => toUserConnection(follower)),
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const getProfileFollowing = async (
  userId: string,
  { page, limit }: UserConnectionsQuery,
): Promise<UserConnectionsPage> => {
  await assertProfileExists(userId);

  const where: Prisma.FollowWhereInput = {
    followerId: userId,
  };

  const [total, follows] = await Promise.all([
    prisma.follow.count({ where }),
    prisma.follow.findMany({
      where,
      select: {
        following: { select: userConnectionSelect },
      },
      orderBy: [{ createdAt: "desc" }, { followingId: "desc" }],
      skip: getSkip(page, limit),
      take: limit,
    }),
  ]);

  return {
    data: follows.map(({ following }) => toUserConnection(following)),
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const followUser = async (followerId: string, followingId: string) => {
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

export const unfollowUser = async (followerId: string, followingId: string) => {
  const { count } = await prisma.follow.deleteMany({
    where: { followerId, followingId },
  });

  if (count === 0) {
    throw createHttpError(404, FOLLOW_NOT_FOUND_MESSAGE);
  }
};

export const updateAvatar = async (userId: string, filePath: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      avatar: true,
      avatarPublicId: true,
    },
  });

  if (!user) {
    throw createHttpError(404, USER_NOT_FOUND_MESSAGE);
  }

  const image = await uploadToCloudinary(filePath, "avatars");

  let updatedUser: { avatar: string | null };

  try {
    updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        avatar: image.url,
        avatarPublicId: image.publicId,
      },
      select: {
        avatar: true,
      },
    });
  } catch (error) {
    await deleteFromCloudinary(image.publicId);
    throw error;
  }

  if (user.avatarPublicId && user.avatarPublicId !== image.publicId) {
    await deleteFromCloudinary(user.avatarPublicId);
  }

  return updatedUser;
};
