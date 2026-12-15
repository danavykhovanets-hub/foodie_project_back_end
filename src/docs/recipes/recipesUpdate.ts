import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import {
  showContent,
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import {
  recipeDetailsSchema,
  recipeIdParamsSchema,
  updateRecipeBodySchema,
} from "../../validators/recipesValidator.ts";

const INGREDIENTS_EXAMPLE = [
  { id: "640c2dd963a319ea671e3796", measure: "3 cups" },
  { id: "640c2dd963a319ea671e37aa" },
];

const updateRecipeJsonSchema = updateRecipeBodySchema
  .extend({
    thumb: z.string().nullable().optional().openapi({
      description:
        "`null` or an empty string removes the photo. Any other string (e.g. the current photo URL) is ignored",
      example: null,
    }),
  })
  .openapi("UpdateRecipeJsonBody");

const updateRecipeMultipartSchema = updateRecipeBodySchema
  .extend({
    thumb: z.file().optional().openapi({
      type: "string",
      format: "binary",
      description:
        "New recipe photo: JPEG, PNG or WEBP, up to 5 MB. To remove the photo, send `thumb` as an empty text field instead",
    }),
    ingredients: z
      .string()
      .optional()
      .openapi({
        description:
          "JSON array of `{ id, measure? }`, 1..30 items, ingredient ids must not repeat. Replaces the whole list",
        example: JSON.stringify(INGREDIENTS_EXAMPLE),
      }),
  })
  .openapi("UpdateRecipeMultipartBody");

registry.registerPath({
  method: "patch",
  path: "/recipes/{id}",
  tags: ["Recipes"],
  summary: "Update own recipe",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`. Only the recipe owner can update it. Send only the fields to change: an absent field stays unchanged. `null` or an empty string clears an optional field (`description`, `time`, `areaId`, `thumb`); required fields cannot be cleared. `ingredients` replaces the whole list. Send `multipart/form-data` to attach a new photo, or `application/json` without a photo. A non-existent category, area or ingredient responds 400.",
  security: [{ bearerAuth: [] }],
  request: {
    params: recipeIdParamsSchema,
    body: {
      required: true,
      content: {
        ...showContent(updateRecipeMultipartSchema, "multipart/form-data")
          .content,
        ...showContent(updateRecipeJsonSchema).content,
      },
    },
  },
  responses: {
    ...showResponseType(200, "Updated recipe details", recipeDetailsSchema),
    ...showResponseType(
      400,
      "Invalid id, body or photo, nothing to update, or category, area or ingredient not found",
      z.union([ValidationErrorResponseSchema, ErrorResponseSchema]),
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
    ...showResponseType(
      502,
      "Image upload to Cloudinary failed",
      ErrorResponseSchema,
    ),
  },
});
