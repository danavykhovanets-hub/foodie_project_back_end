import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import { showResponseType, ErrorResponseSchema } from "../globalHelpers.ts";

export const ingredientResponseSchema = z.object({
  id: z.string().openapi({
    example: "640c2dd963a319ea671e383b",
  }),
  name: z.string().openapi({
    example: "Ackee",
  }),
  description: z.string().nullable().openapi({
    example: "A fruit that is native to West Africa.",
  }),
  img: z.string().nullable().openapi({
    example:
      "https://ftp.goit.study/img/so-yummy/ingredients/640c2dd963a319ea671e383b.png",
  }),
});

const IngredientSchema = registry.register(
  "Ingredient",
  ingredientResponseSchema
);

registry.registerPath({
  method: "get",
  path: "/ingredients",
  tags: ["Ingredients"],
  summary: "Get all ingredients",
  description: "Retrieve all available ingredients sorted by name.",
  security: [],
  responses: {
    ...showResponseType(
      200,
      "Ingredients retrieved successfully",
      z.array(IngredientSchema)
    ),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
