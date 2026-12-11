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

const UserRecipesPageSchema = registry.register(
  "UserRecipesPage",
  userRecipesPageSchema,
);

registry.registerPath({
  method: "get",
  path: "/recipes/my",
  tags: ["Recipes"],
  summary: "Get own recipes with pagination",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`. Returns the recipes of the authenticated user, from the newest to the oldest. Empty and unknown query parameters are ignored.",
  security: [{ bearerAuth: [] }],
  request: { query: userRecipesQuerySchema },
  responses: {
    ...showResponseType(200, "Page of own recipes", UserRecipesPageSchema),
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
