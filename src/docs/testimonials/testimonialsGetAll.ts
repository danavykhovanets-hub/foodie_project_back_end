import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";
import { testimonialSchema } from "../../validators/testimonialsValidator.ts";
import { showResponseType, ErrorResponseSchema } from "../globalHelpers.ts";

const TestimonialSchema = registry.register("Testimonial", testimonialSchema);

registry.registerPath({
  method: "get",
  path: "/testimonials",
  tags: ["Testimonials"],
  summary: "Get all testimonials",
  description:
    "Public route: returns all testimonials for the landing page. No authentication required.",
  security: [],
  responses: {
    ...showResponseType(
      200,
      "List of testimonials",
      z.array(TestimonialSchema),
    ),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
