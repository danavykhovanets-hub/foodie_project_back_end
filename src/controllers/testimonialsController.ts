import type { Request, Response } from "express";

import * as testimonialsService from "../services/testimonialsService.ts";
import { showRequestInfoLog } from "../utils/loggers.ts";

export const getTestimonials = async (req: Request, res: Response) => {
  const testimonials = await testimonialsService.getTestimonials();

  showRequestInfoLog("Testimonials fetched", req, {
    count: testimonials.length,
  });
  res.status(200).json(testimonials);
};
