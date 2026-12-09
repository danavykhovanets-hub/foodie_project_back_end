import { registry } from "../../openapiRegistry.ts";

import {
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import {
  recipeDetailsSchema,
  recipeIdParamsSchema,
} from "../../validators/recipesValidator.ts";

const RecipeDetailsSchema = registry.register(
  "RecipeDetails",
  recipeDetailsSchema,
);

registry.registerPath({
  method: "get",
  path: "/recipes/{id}",
  tags: ["Recipes"],
  summary: "Get recipe details by id",
  request: { params: recipeIdParamsSchema },
  responses: {
    ...showResponseType(200, "Recipe details", RecipeDetailsSchema),
    ...showResponseType(
      400,
      "Invalid recipe id",
      ValidationErrorResponseSchema,
    ),
    ...showResponseType(404, "Recipe not found", ErrorResponseSchema),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
