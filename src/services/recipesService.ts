import createHttpError from "http-errors";

import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import { INGREDIENT_NOT_FOUND_MESSAGE } from "../constants/recipes.ts";
import { buildPaginationMeta, getSkip } from "../utils/pagination.ts";
import { getPreviewUrl, getRecipeImageUrl } from "./cloudinary.ts";
import type {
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

export const recipePreviewSelect = {
  id: true,
  title: true,
  description: true,
  thumb: true,
  thumbPublicId: true,
  owner: { select: { id: true, name: true, avatar: true } },
} satisfies Prisma.RecipeSelect;

type RecipePreviewRow = Omit<RecipePreview, "preview"> & {
  thumb: string | null;
  thumbPublicId: string | null;
};

export const toRecipePreview = (row: RecipePreviewRow): RecipePreview => ({
  id: row.id,
  title: row.title,
  description: row.description,
  preview: getPreviewUrl(row.thumb, row.thumbPublicId),
  owner: row.owner,
});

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

  // Any match proves the ingredient exists, so the lookup runs only for empty results.
  if (ingredientId && total === 0) {
    const ingredient = await prisma.ingredient.findUnique({
      where: { id: ingredientId },
      select: { id: true },
    });

    if (!ingredient) {
      throw createHttpError(400, INGREDIENT_NOT_FOUND_MESSAGE);
    }
  }

  return {
    data: rows.map(toRecipePreview),
    pagination: buildPaginationMeta(total, page, limit),
  };
};
