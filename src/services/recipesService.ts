import createHttpError from "http-errors";

import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import {
  RECIPE_FORBIDDEN_MESSAGE,
  RECIPE_NOT_FOUND_MESSAGE,
} from "../constants/recipes.ts";
import { deleteFromCloudinary } from "./cloudinary.ts";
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

export const getOwnedRecipe = async (id: string, userId: string) => {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: { id: true, ownerId: true, thumbPublicId: true },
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
  const { thumbPublicId } = await getOwnedRecipe(id, userId);

  await prisma.recipe.delete({ where: { id } });
  await deleteFromCloudinary(thumbPublicId);
};
