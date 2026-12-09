import { Router } from "express";

import "../docs/recipes/index.ts";
import {
  getRecipes,
  getPopularRecipes,
  getRecipeById,
} from "../controllers/recipesController.ts";
import { validateParams } from "../middleware/validate.ts";
import { recipeIdParamsSchema } from "../validators/recipesValidator.ts";

const recipesRouter = Router();

recipesRouter.get("/", getRecipes);
recipesRouter.get("/popular", getPopularRecipes);
recipesRouter.get("/:id", validateParams(recipeIdParamsSchema), getRecipeById);

export default recipesRouter;
