import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { UNAUTHORIZED_MESSAGE } from "../constants/auth.ts";
import { RECIPE_NOT_FOUND_MESSAGE } from "../constants/recipes.ts";
import * as recipesService from "../services/recipesService.ts";
import { showRequestInfoLog, showRequestWarningLog } from "../utils/loggers.ts";
import type {
  CreateRecipeInput,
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
    throw createHttpError(404, RECIPE_NOT_FOUND_MESSAGE);
  }

  showRequestInfoLog("Recipe fetched", req, { recipeId: id });
  res.json(recipe);
};

export const createRecipe = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized request to create recipe", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const recipe = await recipesService.createRecipe(
    req.user.id,
    req.body as CreateRecipeInput,
    req.file?.path,
  );

  showRequestInfoLog("Recipe created", req, { recipeId: recipe.id });
  res.status(201).json(recipe);
};

export const addFavorite = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized request to add favorite", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const { id } = req.params as RecipeIdParams;

  await recipesService.addFavorite(req.user.id, id);

  showRequestInfoLog("Recipe added to favorites", req, { recipeId: id });
  res.status(201).json({ recipeId: id });
};

export const removeFavorite = async (req: Request, res: Response) => {
  if (!req.user) {
    showRequestWarningLog("Unauthorized request to remove favorite", req);
    throw createHttpError(401, UNAUTHORIZED_MESSAGE);
  }

  const { id } = req.params as RecipeIdParams;

  await recipesService.removeFavorite(req.user.id, id);

  showRequestInfoLog("Recipe removed from favorites", req, { recipeId: id });
  res.status(204).send();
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
