import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import {
  showContent,
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import {
  createRecipeSchema,
  recipeDetailsSchema,
} from "../../validators/recipesValidator.ts";

const INGREDIENTS_EXAMPLE = [
  { id: "640c2dd963a319ea671e3796", measure: "2 cups" },
  { id: "640c2dd963a319ea671e37aa" },
];

const createRecipeJsonSchema = createRecipeSchema.openapi(
  "CreateRecipeJsonBody",
);

const createRecipeMultipartSchema = createRecipeSchema
  .extend({
    thumb: z.file().optional().openapi({
      type: "string",
      format: "binary",
      description: "Recipe photo: JPEG, PNG or WEBP, up to 5 MB",
    }),
    ingredients: z.string().openapi({
      description:
        "JSON array of `{ id, measure? }`, 1..30 items, ingredient ids must not repeat",
      example: JSON.stringify(INGREDIENTS_EXAMPLE),
    }),
  })
  .openapi("CreateRecipeMultipartBody");

registry.registerPath({
  method: "post",
  path: "/recipes",
  tags: ["Recipes"],
  summary: "Create a recipe",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`. Send `multipart/form-data` to attach a photo, or `application/json` without a photo. Empty or `null` optional fields are treated as not set. A non-existent category, area or ingredient responds 400.",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      required: true,
      content: {
        ...showContent(createRecipeMultipartSchema, "multipart/form-data")
          .content,
        ...showContent(createRecipeJsonSchema).content,
      },
    },
  },
  responses: {
    ...showResponseType(201, "Created recipe details", recipeDetailsSchema),
    ...showResponseType(
      400,
      "Invalid body or photo, or category, area or ingredient not found",
      z.union([ValidationErrorResponseSchema, ErrorResponseSchema]),
    ),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
    ...showResponseType(
      502,
      "Image upload to Cloudinary failed",
      ErrorResponseSchema,
    ),
  },
});
