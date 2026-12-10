import { Router } from "express";

import { getTestimonials } from "../controllers/testimonialsController.ts";

const testimonialsRouter = Router();

testimonialsRouter.get("/", getTestimonials);

export default testimonialsRouter;
