import { Router } from "express";

import { getAreas } from "../controllers/areasController.ts";

const areasRouter = Router();

areasRouter.get("/", getAreas);

export default areasRouter;
