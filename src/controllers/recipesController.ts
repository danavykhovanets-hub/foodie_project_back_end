import type { Request, Response } from "express";
import createHttpError from "http-errors";

import * as recipesService from "../services/recipesService.ts";
import { showRequestInfoLog } from "../utils/loggers.ts";
import type {
  RecipeIdParams,
  RecipesQuery,
} from "../validators/recipesValidator.ts";

const sendNotImplemented = (res: Response) => {
  res.status(501).json({ error: "Not implemented" });
};

export const getRecipes = async (req: Request, res: Response) => {
  const query = req.query as unknown as RecipesQuery;

  const page = await recipesService.findRecipes(query);

  showRequestInfoLog("Recipes fetched", req, {
    ...query,
    total: page.pagination.total,
  });
  res.json(page);
};

export const getPopularRecipes = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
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
