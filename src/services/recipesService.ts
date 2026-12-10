import createHttpError from "http-errors";

import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import {
  AREA_NOT_FOUND_MESSAGE,
  CATEGORY_NOT_FOUND_MESSAGE,
  FAVORITE_ALREADY_EXISTS_MESSAGE,
  FAVORITE_NOT_FOUND_MESSAGE,
  INGREDIENT_NOT_FOUND_MESSAGE,
  RECIPE_FORBIDDEN_MESSAGE,
  RECIPE_NOT_FOUND_MESSAGE,
} from "../constants/recipes.ts";
import { buildPaginationMeta, getSkip } from "../utils/pagination.ts";
import {
  deleteFromCloudinary,
  getPreviewUrl,
  getRecipeImageUrl,
} from "./cloudinary.ts";
import type {
  PopularRecipes,
  PopularRecipesQuery,
  RecipeDetails,
  RecipePreview,
  RecipesPage,
  RecipesQuery,
} from "../validators/recipesValidator.ts";

const recipeDetailsSelect = {
  id: true,
  title: true,
  description: true,
  instructions: true,
  thumb: true,
  thumbPublicId: true,
  time: true,
  category: { select: { id: true, name: true } },
  area: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true, avatar: true } },
  ingredients: {
    select: {
      measure: true,
      ingredient: { select: { id: true, name: true, img: true } },
    },
  },
} satisfies Prisma.RecipeSelect;

export const getRecipeById = async (
  id: string,
): Promise<RecipeDetails | null> => {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: recipeDetailsSelect,
  });

  if (!recipe) return null;

  const { ingredients, thumb, thumbPublicId, ...rest } = recipe;

  return {
    ...rest,
    thumb: getRecipeImageUrl(thumb, thumbPublicId),
    ingredients: ingredients.map(({ measure, ingredient }) => ({
      ...ingredient,
      measure,
    })),
  };
};

const assertRecipeExists = async (id: string) => {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!recipe) {
    throw createHttpError(404, RECIPE_NOT_FOUND_MESSAGE);
  }
};

export const addFavorite = async (userId: string, recipeId: string) => {
  await assertRecipeExists(recipeId);

  try {
    await prisma.favorite.create({ data: { userId, recipeId } });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw createHttpError(409, FAVORITE_ALREADY_EXISTS_MESSAGE);
    }
    throw error;
  }
};

export const removeFavorite = async (userId: string, recipeId: string) => {
  const { count } = await prisma.favorite.deleteMany({
    where: { userId, recipeId },
  });

  if (count === 0) {
    await assertRecipeExists(recipeId);
    throw createHttpError(404, FAVORITE_NOT_FOUND_MESSAGE);
  }
};

export const getOwnedRecipe = async (id: string, userId: string) => {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: { id: true, ownerId: true, thumbPublicId: true, previewPublicId: true },
  });

  if (!recipe) {
    throw createHttpError(404, RECIPE_NOT_FOUND_MESSAGE);
  }

  if (recipe.ownerId !== userId) {
    throw createHttpError(403, RECIPE_FORBIDDEN_MESSAGE);
  }

  return recipe;
};

export const deleteRecipe = async (id: string, userId: string) => {
  const { thumbPublicId, previewPublicId } = await getOwnedRecipe(id, userId);

  await prisma.recipe.delete({ where: { id } });
  await deleteFromCloudinary(thumbPublicId);
  if (previewPublicId && previewPublicId !== thumbPublicId) {
    await deleteFromCloudinary(previewPublicId);
  }
};

export const recipePreviewSelect = {
  id: true,
  title: true,
  description: true,
  thumb: true,
  thumbPublicId: true,
  owner: { select: { id: true, name: true, avatar: true } },
} satisfies Prisma.RecipeSelect;

type RecipePreviewRow = Prisma.RecipeGetPayload<{
  select: typeof recipePreviewSelect;
}>;

export const toRecipePreview = (row: RecipePreviewRow): RecipePreview => ({
  id: row.id,
  title: row.title,
  description: row.description,
  preview: getPreviewUrl(row.thumb, row.thumbPublicId),
  owner: row.owner,
});

const exists = { id: true } as const;

const assertFiltersExist = async ({
  categoryId,
  areaId,
  ingredientId,
}: Pick<RecipesQuery, "categoryId" | "areaId" | "ingredientId">) => {
  const [category, area, ingredient] = await Promise.all([
    categoryId &&
      prisma.category.findUnique({ where: { id: categoryId }, select: exists }),
    areaId && prisma.area.findUnique({ where: { id: areaId }, select: exists }),
    ingredientId &&
      prisma.ingredient.findUnique({
        where: { id: ingredientId },
        select: exists,
      }),
  ]);

  if (categoryId && !category) {
    throw createHttpError(400, CATEGORY_NOT_FOUND_MESSAGE);
  }
  if (areaId && !area) {
    throw createHttpError(400, AREA_NOT_FOUND_MESSAGE);
  }
  if (ingredientId && !ingredient) {
    throw createHttpError(400, INGREDIENT_NOT_FOUND_MESSAGE);
  }
};

export const findRecipes = async ({
  categoryId,
  areaId,
  ingredientId,
  page,
  limit,
}: RecipesQuery): Promise<RecipesPage> => {
  const where: Prisma.RecipeWhereInput = {
    categoryId,
    areaId,
    ...(ingredientId && { ingredients: { some: { ingredientId } } }),
  };

  const [total, rows] = await Promise.all([
    prisma.recipe.count({ where }),
    prisma.recipe.findMany({
      where,
      select: recipePreviewSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: getSkip(page, limit),
      take: limit,
    }),
  ]);

  // Any match proves every filter exists, so the lookups run only for empty results.
  if (total === 0) {
    await assertFiltersExist({ categoryId, areaId, ingredientId });
  }

  return {
    data: rows.map(toRecipePreview),
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const findPopularRecipes = async ({
  limit,
}: PopularRecipesQuery): Promise<PopularRecipes> => {
  const rows = await prisma.recipe.findMany({
    select: recipePreviewSelect,
    orderBy: [{ favoritedBy: { _count: "desc" } }, { id: "asc" }],
    take: limit,
  });

  return { data: rows.map(toRecipePreview) };
};
