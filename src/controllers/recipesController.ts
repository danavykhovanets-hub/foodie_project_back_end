import type { Request, Response } from "express";
import createHttpError from "http-errors";

import { UNAUTHORIZED_MESSAGE } from "../constants/auth.ts";
import * as recipesService from "../services/recipesService.ts";
import { showRequestInfoLog, showRequestWarningLog } from "../utils/loggers.ts";
import type { RecipeIdParams } from "../validators/recipesValidator.ts";

const sendNotImplemented = (res: Response) => {
  res.status(501).json({ error: "Not implemented" });
};

export const getRecipes = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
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
