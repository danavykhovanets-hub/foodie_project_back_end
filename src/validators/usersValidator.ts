import { z } from "./config.ts";
import {
  INVALID_USER_ID_MESSAGE,
  USER_ID_PATTERN,
} from "../constants/users.ts";

import { userRecipePreviewSchema } from "./recipesValidator.ts";

export const userIdParamsSchema = z.object({
  id: z
    .string()
    .regex(USER_ID_PATTERN, INVALID_USER_ID_MESSAGE)
    .openapi({ example: "64c8d958249fae54bae90bb9" }),
});

export type UserIdParams = z.infer<typeof userIdParamsSchema>;

const countSchema = z.number().int().nonnegative();

export const currentUserSchema = z.object({
  id: z.string().openapi({ example: "64c8d958249fae54bae90bb9" }),
  name: z.string().openapi({ example: "John Doe" }),
  email: z.email().openapi({ example: "john@example.com" }),
  avatar: z.url().nullable().openapi({
    example:
      "https://res.cloudinary.com/demo/image/upload/v1/foodies/avatars/abc123.jpg",
  }),
  recipesCount: countSchema.openapi({
    description: "Recipes created by the user",
    example: 12,
  }),
  favoritesCount: countSchema.openapi({
    description: "Recipes the user added to favorites",
    example: 5,
  }),
  followersCount: countSchema.openapi({
    description: "Users who follow the user",
    example: 3,
  }),
  followingCount: countSchema.openapi({
    description: "Users the user follows",
    example: 7,
  }),
  favoriteIds: z.array(z.string()).openapi({
    description:
      "Ids of all recipes in the user's favorites, most recently added first",
    example: ["6462a8f74c3d0ddd28897fc1", "6462a8f74c3d0ddd28897fbc"],
  }),
  followingIds: z.array(z.string()).openapi({
    description:
      "Ids of all users the current user follows, most recently followed first",
    example: ["64c8d958249fae54bae90bb8", "64c8d958249fae54bae90bb7"],
  }),
});

export type CurrentUser = z.infer<typeof currentUserSchema>;

export const userDetailsSchema = currentUserSchema.pick({
  id: true,
  name: true,
  email: true,
  avatar: true,
  recipesCount: true,
  followersCount: true,
});

export type UserDetails = z.infer<typeof userDetailsSchema>;

export const userPublicProfileSchema = z.object({
  id: z.string().openapi({ example: "64c8d958249fae54bae90bb8" }),
  name: z.string().openapi({ example: "Jane Doe" }),
  avatar: z.url().nullable().openapi({
    example:
      "https://res.cloudinary.com/demo/image/upload/v1/foodies/avatars/def456.jpg",
  }),
  recipesCount: countSchema.openapi({
    description: "Recipes created by the user",
    example: 12,
  }),
});

export type UserPublicProfile = z.infer<typeof userPublicProfileSchema>;

const paginationParam = (max: number, defaultValue: number) =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.coerce.number().int().min(1).max(max).default(defaultValue),
  );

export const userConnectionsQuerySchema = z.object({
  page: paginationParam(10000, 1),
  limit: paginationParam(12, 5),
});

export type UserConnectionsQuery = z.infer<typeof userConnectionsQuerySchema>;

export const userConnectionSchema = userPublicProfileSchema.extend({
  recentRecipes: z.array(
    userRecipePreviewSchema.pick({
      id: true,
      title: true,
      thumb: true,
      thumbPublicId: true,
    }),
  ),
});

export type UserConnection = z.infer<typeof userConnectionSchema>;

export const userConnectionsPageSchema = z.object({
  data: z.array(userConnectionSchema),
  pagination: z.object({
    total: z.number().int(),
    page: z.number().int(),
    totalPages: z.number().int(),
    perPage: z.number().int(),
  }),
});

export type UserConnectionsPage = z.infer<typeof userConnectionsPageSchema>;

export const followResponseSchema = z.object({
  followingId: z.string().openapi({
    example: "64c8d958249fae54bae90bb8",
  }),
});

export const updateAvatarSchema = z.object({
  avatar: z.file().openapi({
    type: "string",
    format: "binary",
    description: "User avatar: JPEG, PNG or WebP, up to 5 MB",
  }),
});

export const updateAvatarResponseSchema = z.object({
  avatar: z.url().openapi({
    example:
      "https://res.cloudinary.com/demo/image/upload/foodies/avatars/avatar.jpg",
  }),
});
