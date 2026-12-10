import { Router } from "express";

import {
  getRecipes,
  getPopularRecipes,
  getRecipeById,
} from "../controllers/recipesController.ts";

const recipesRouter = Router();

recipesRouter.get("/", getRecipes);
recipesRouter.get("/popular", getPopularRecipes);
recipesRouter.get("/:id", getRecipeById);

export default recipesRouter;
