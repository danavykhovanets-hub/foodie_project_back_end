import { registry } from "../../openapi.ts";
import { z } from "../../validators/config.ts";
import {
  recipeDetailsSchema,
  recipeIdParamsSchema,
} from "../../validators/recipesValidator.ts";

const ErrorResponseSchema = registry.register(
  "ErrorResponse",
  z.object({ error: z.string() }),
);

const ValidationErrorResponseSchema = registry.register(
  "ValidationErrorResponse",
  z.object({
    error: z.literal("Validation failed"),
    details: z.record(z.string(), z.array(z.string())),
  }),
);

const RecipeDetailsSchema = registry.register(
  "RecipeDetails",
  recipeDetailsSchema,
);

const jsonContent = (schema: z.ZodType) => ({
  "application/json": { schema },
});

registry.registerPath({
  method: "get",
  path: "/recipes/{id}",
  tags: ["Recipes"],
  summary: "Get recipe details by id",
  request: { params: recipeIdParamsSchema },
  responses: {
    200: {
      description: "Recipe details",
      content: jsonContent(RecipeDetailsSchema),
    },
    400: {
      description: "Invalid recipe id",
      content: jsonContent(ValidationErrorResponseSchema),
    },
    404: {
      description: "Recipe not found",
      content: jsonContent(ErrorResponseSchema),
    },
    500: {
      description: "Internal server error",
      content: jsonContent(ErrorResponseSchema),
    },
  },
});
