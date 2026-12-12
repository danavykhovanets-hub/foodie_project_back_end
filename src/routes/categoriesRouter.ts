import { Router } from "express";

import { getCategories } from "../controllers/categoriesController.ts";

const categoriesRouter = Router();

categoriesRouter.get("/", getCategories);

export default categoriesRouter;
