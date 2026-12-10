import { Router } from "express";

import {
  getRecipes,
  getPopularRecipes,
  getRecipeById,
  addFavorite,
  removeFavorite,
} from "../controllers/recipesController.ts";
import authenticate from "../middleware/authenticate.ts";
import { validateParams } from "../middleware/validate.ts";
import { recipeIdParamsSchema } from "../validators/recipesValidator.ts";

const recipesRouter = Router();

recipesRouter.get("/", getRecipes);
recipesRouter.get("/popular", getPopularRecipes);
recipesRouter.get("/:id", validateParams(recipeIdParamsSchema), getRecipeById);
recipesRouter.post(
  "/:id/favorite",
  authenticate,
  validateParams(recipeIdParamsSchema),
  addFavorite,
);
recipesRouter.delete(
  "/:id/favorite",
  authenticate,
  validateParams(recipeIdParamsSchema),
  removeFavorite,
);

export default recipesRouter;
