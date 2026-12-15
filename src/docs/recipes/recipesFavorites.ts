import { registry } from "../../openapiRegistry.ts";

import {
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import {
  userRecipesPageSchema,
  userRecipesQuerySchema,
} from "../../validators/recipesValidator.ts";

registry.registerPath({
  method: "get",
  path: "/recipes/favorites",
  tags: ["Recipes"],
  summary: "Get favorite recipes with pagination",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`. Returns the recipes the authenticated user added to favorites, the most recently added first. Empty and unknown query parameters are ignored.",
  security: [{ bearerAuth: [] }],
  request: { query: userRecipesQuerySchema },
  responses: {
    ...showResponseType(200, "Page of favorite recipes", userRecipesPageSchema),
    ...showResponseType(
      400,
      "Invalid query parameters",
      ValidationErrorResponseSchema,
    ),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
