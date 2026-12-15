import { Router } from "express";

import {
  getRecipes,
  getPopularRecipes,
  getRecipeById,
  getMyRecipes,
  getFavoriteRecipes,
  createRecipe,
  addFavorite,
  removeFavorite,
  deleteRecipe,
  updateRecipe,
} from "../controllers/recipesController.ts";
import authenticate from "../middleware/authenticate.ts";
import { uploadImage } from "../middleware/upload.ts";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/validate.ts";
import {
  createRecipeSchema,
  popularRecipesQuerySchema,
  recipeIdParamsSchema,
  recipesQuerySchema,
  updateRecipeSchema,
  userRecipesQuerySchema,
} from "../validators/recipesValidator.ts";

const recipesRouter = Router();

recipesRouter.get("/", validateQuery(recipesQuerySchema), getRecipes);
recipesRouter.post(
  "/",
  authenticate,
  uploadImage("thumb"),
  validateBody(createRecipeSchema),
  createRecipe,
);
recipesRouter.get(
  "/popular",
  validateQuery(popularRecipesQuerySchema),
  getPopularRecipes,
);
recipesRouter.get(
  "/my",
  authenticate,
  validateQuery(userRecipesQuerySchema),
  getMyRecipes,
);
recipesRouter.get(
  "/favorites",
  authenticate,
  validateQuery(userRecipesQuerySchema),
  getFavoriteRecipes,
);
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
recipesRouter.patch(
  "/:id",
  authenticate,
  validateParams(recipeIdParamsSchema),
  uploadImage("thumb"),
  validateBody(updateRecipeSchema),
  updateRecipe,
);
recipesRouter.delete(
  "/:id",
  authenticate,
  validateParams(recipeIdParamsSchema),
  deleteRecipe,
);

export default recipesRouter;
