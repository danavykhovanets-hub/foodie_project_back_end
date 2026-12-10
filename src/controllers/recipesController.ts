import type { Request, Response } from "express";
import createHttpError from "http-errors";

import * as recipesService from "../services/recipesService.ts";
import { showRequestInfoLog } from "../utils/loggers.ts";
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
