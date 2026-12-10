import { registry } from "../../openapiRegistry.ts";

import {
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import {
  favoriteResponseSchema,
  recipeIdParamsSchema,
} from "../../validators/recipesValidator.ts";

const PRIVATE_ROUTE_DESCRIPTION =
  "Private route: send the access token in the Authorization header as `Bearer <token>`.";

const commonErrors = {
  ...showResponseType(400, "Invalid recipe id", ValidationErrorResponseSchema),
  ...showResponseType(
    401,
    "Missing, invalid or expired access token",
    ErrorResponseSchema,
  ),
  ...showResponseType(500, "Internal server error", ErrorResponseSchema),
};

registry.registerPath({
  method: "post",
  path: "/recipes/{id}/favorite",
  tags: ["Recipes"],
  summary: "Add a recipe to the current user's favorites",
  description: PRIVATE_ROUTE_DESCRIPTION,
  security: [{ bearerAuth: [] }],
  request: { params: recipeIdParamsSchema },
  responses: {
    ...showResponseType(
      201,
      "Recipe added to favorites",
      favoriteResponseSchema,
    ),
    ...commonErrors,
    ...showResponseType(404, "Recipe not found", ErrorResponseSchema),
    ...showResponseType(
      409,
      "Recipe is already in favorites",
      ErrorResponseSchema,
    ),
  },
});

registry.registerPath({
  method: "delete",
  path: "/recipes/{id}/favorite",
  tags: ["Recipes"],
  summary: "Remove a recipe from the current user's favorites",
  description: PRIVATE_ROUTE_DESCRIPTION,
  security: [{ bearerAuth: [] }],
  request: { params: recipeIdParamsSchema },
  responses: {
    204: { description: "Recipe removed from favorites" },
    ...commonErrors,
    ...showResponseType(
      404,
      "Recipe not found, or the recipe is not in favorites",
      ErrorResponseSchema,
    ),
  },
});
