import type { Request, Response } from "express";

import { getAllIngredients } from "../services/ingredientsServices.ts";
import { showRequestInfoLog } from "../utils/loggers.ts";

export const getIngredients = async (req: Request, res: Response) => {
  const ingredients = await getAllIngredients();

  showRequestInfoLog("Ingredients retrieved successfully.", req, {
    count: ingredients.length,
  });

  res.status(200).json(ingredients);
};
