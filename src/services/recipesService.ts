import createHttpError from "http-errors";

import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import {
  FAVORITE_ALREADY_EXISTS_MESSAGE,
  FAVORITE_NOT_FOUND_MESSAGE,
  RECIPE_NOT_FOUND_MESSAGE,
} from "../constants/recipes.ts";
import type { RecipeDetails } from "../validators/recipesValidator.ts";

const recipeDetailsSelect = {
  id: true,
  title: true,
  description: true,
  instructions: true,
  thumb: true,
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

  const { ingredients, ...rest } = recipe;

  return {
    ...rest,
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
