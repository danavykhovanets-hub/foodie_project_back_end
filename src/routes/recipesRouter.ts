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

const recipesRouter = Router();

recipesRouter.get("/", getRecipes);
recipesRouter.get("/popular", getPopularRecipes);
recipesRouter.get("/:id", validateParams(recipeIdParamsSchema), getRecipeById);
recipesRouter.delete(
  "/:id",
  authenticate,
  validateParams(recipeIdParamsSchema),
  deleteRecipe,
);

export default recipesRouter;
