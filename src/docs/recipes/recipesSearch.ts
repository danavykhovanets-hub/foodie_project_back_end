import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import {
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import {
  recipesPageSchema,
  recipesQuerySchema,
} from "../../validators/recipesValidator.ts";

const RecipesPageSchema = registry.register("RecipesPage", recipesPageSchema);

registry.registerPath({
  method: "get",
  path: "/recipes",
  tags: ["Recipes"],
  summary: "Search recipes with filters and pagination",
  description:
    "Public route. Filters by `categoryId`, `areaId`, `ingredientId` and `ownerId` are combined with AND; a non-existent filter id responds 400. Empty and unknown query parameters are ignored. Recipes are sorted from the newest to the oldest.",
  request: { query: recipesQuerySchema },
  responses: {
    ...showResponseType(200, "Page of recipe previews", RecipesPageSchema),
    ...showResponseType(
      400,
      "Invalid query parameters, or category, area, ingredient or user not found",
      z.union([ValidationErrorResponseSchema, ErrorResponseSchema]),
    ),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
