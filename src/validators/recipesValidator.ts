import { z } from "./config.ts";

export const recipeIdParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[a-zA-Z0-9]{20,30}$/, "Invalid recipe id")
    .openapi({ example: "6462a8f74c3d0ddd28897fcd" }),
});

export type RecipeIdParams = z.infer<typeof recipeIdParamsSchema>;

const refSchema = z.object({ id: z.string(), name: z.string() });

export const recipeDetailsSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  instructions: z.string(),
  thumb: z.string().nullable(),
  time: z.number().int().nullable().openapi({ description: "Minutes" }),
  category: refSchema,
  area: refSchema.nullable(),
  owner: z.object({
    id: z.string(),
    name: z.string(),
    avatar: z.string().nullable(),
  }),
  ingredients: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      img: z.string().nullable(),
      measure: z.string().nullable(),
    }),
  ),
});

export type RecipeDetails = z.infer<typeof recipeDetailsSchema>;

export const favoriteResponseSchema = z.object({
  recipeId: z.string().openapi({ example: "6462a8f74c3d0ddd28897fcd" }),
});
