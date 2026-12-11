import { Router } from "express";

import { getIngredients } from "../controllers/ingredientsController.ts";

const ingredientsRouter = Router();

ingredientsRouter.get("/", getIngredients);

export default ingredientsRouter;
