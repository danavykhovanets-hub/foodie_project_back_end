import { Router } from "express";

import {
  getRecipes,
  getPopularRecipes,
  getRecipeById,
  deleteRecipe,
} from "../controllers/recipesController.ts";
import authenticate from "../middleware/authenticate.ts";
import { validateParams } from "../middleware/validate.ts";
import { recipeIdParamsSchema } from "../validators/recipesValidator.ts";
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
recipesRouter.delete(
  "/:id",
  authenticate,
  validateParams(recipeIdParamsSchema),
  deleteRecipe,
);

export default recipesRouter;
