import { registry } from "../../openapi.ts";
import { z } from "../../validators/config.ts";
import { testimonialSchema } from "../../validators/testimonialsValidator.ts";

const errorResponseSchema = z.object({ error: z.string() });

const TestimonialSchema = registry.register("Testimonial", testimonialSchema);

const jsonContent = (schema: z.ZodType) => ({
  "application/json": { schema },
});

registry.registerPath({
  method: "get",
  path: "/testimonials",
  tags: ["Testimonials"],
  summary: "Get all testimonials",
  description:
    "Public route: returns all testimonials for the landing page. No authentication required.",
  responses: {
    200: {
      description: "List of testimonials",
      content: jsonContent(z.array(TestimonialSchema)),
    },
    500: {
      description: "Internal server error",
      content: jsonContent(errorResponseSchema),
    },
  },
});
