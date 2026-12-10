import { registry } from "../../openapiRegistry.ts";

import {
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import { recipeIdParamsSchema } from "../../validators/recipesValidator.ts";

registry.registerPath({
  method: "delete",
  path: "/recipes/{id}",
  tags: ["Recipes"],
  summary: "Delete own recipe",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`. Only the recipe owner can delete it; the recipe photo is removed from Cloudinary.",
  security: [{ bearerAuth: [] }],
  request: { params: recipeIdParamsSchema },
  responses: {
    204: { description: "Recipe deleted" },
    ...showResponseType(
      400,
      "Invalid recipe id",
      ValidationErrorResponseSchema,
    ),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(
      403,
      "The recipe belongs to another user",
      ErrorResponseSchema,
    ),
    ...showResponseType(404, "Recipe not found", ErrorResponseSchema),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
