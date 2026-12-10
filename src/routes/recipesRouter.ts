import { Router } from "express";

import {
  getRecipes,
  getPopularRecipes,
  getRecipeById,
} from "../controllers/recipesController.ts";
import { validateParams, validateQuery } from "../middleware/validate.ts";
import {
  popularRecipesQuerySchema,
  recipeIdParamsSchema,
  recipesQuerySchema,
} from "../validators/recipesValidator.ts";

const recipesRouter = Router();

recipesRouter.get("/", validateQuery(recipesQuerySchema), getRecipes);
recipesRouter.get(
  "/popular",
  validateQuery(popularRecipesQuerySchema),
  getPopularRecipes,
);
recipesRouter.get("/:id", validateParams(recipeIdParamsSchema), getRecipeById);

export default recipesRouter;
