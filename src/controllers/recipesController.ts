import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { UNAUTHORIZED_MESSAGE } from "../constants/auth.ts";
import * as recipesService from "../services/recipesService.ts";
import { showRequestInfoLog, showRequestWarningLog } from "../utils/loggers.ts";
import type {
  PopularRecipesQuery,
  RecipeIdParams,
  RecipesQuery,
} from "../validators/recipesValidator.ts";

export const getRecipes = async (req: Request, res: Response) => {
  const query = req.query as unknown as RecipesQuery;

  const page = await recipesService.findRecipes(query);

  showRequestInfoLog("Recipes fetched", req, {
    ...query,
    total: page.pagination.total,
  });
  res.json(page);
};

export const getPopularRecipes = async (req: Request, res: Response) => {
  const query = req.query as unknown as PopularRecipesQuery;

  const popular = await recipesService.findPopularRecipes(query);

  showRequestInfoLog("Popular recipes fetched", req, {
    ...query,
    count: popular.data.length,
  });
  res.json(popular);
};

export const getRecipeById = async (req: Request, res: Response) => {
  const { id } = req.params as RecipeIdParams;

  const recipe = await recipesService.getRecipeById(id);

  if (!recipe) {
    throw createHttpError(404, "Recipe not found");
  }

  showRequestInfoLog("Recipe fetched", req, { recipeId: id });
  res.json(recipe);
};

export const deleteRecipe = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized request to delete recipe", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const { id } = req.params as RecipeIdParams;

  await recipesService.deleteRecipe(id, req.user.id);

  showRequestInfoLog("Recipe deleted", req, { recipeId: id });
  res.status(204).send();
};
