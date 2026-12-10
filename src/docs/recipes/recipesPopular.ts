import { registry } from "../../openapiRegistry.ts";

import {
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import {
  popularRecipesQuerySchema,
  popularRecipesSchema,
} from "../../validators/recipesValidator.ts";

const PopularRecipesSchema = registry.register(
  "PopularRecipes",
  popularRecipesSchema,
);

registry.registerPath({
  method: "get",
  path: "/recipes/popular",
  tags: ["Recipes"],
  summary: "Get the most popular recipes",
  description:
    "Public route. Popularity is the number of users who added the recipe to favorites. Recipes are sorted by popularity, ties are broken by id. Empty and unknown query parameters are ignored.",
  request: { query: popularRecipesQuerySchema },
  responses: {
    ...showResponseType(
      200,
      "Most popular recipe previews",
      PopularRecipesSchema,
    ),
    ...showResponseType(
      400,
      "Invalid query parameters",
      ValidationErrorResponseSchema,
    ),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
