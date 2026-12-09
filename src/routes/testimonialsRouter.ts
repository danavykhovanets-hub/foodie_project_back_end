import { Router } from "express";

import "../docs/testimonials/index.ts";
import { getTestimonials } from "../controllers/testimonialsController.ts";

const testimonialsRouter = Router();

testimonialsRouter.get("/", getTestimonials);

export default testimonialsRouter;
