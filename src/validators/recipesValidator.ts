import { z } from "./config.ts";

const idSchema = (message: string) =>
  z.string().regex(/^[a-zA-Z0-9]{20,30}$/, message);

export const recipeIdParamsSchema = z.object({
  id: idSchema("Invalid recipe id").openapi({
    example: "6462a8f74c3d0ddd28897fcd",
  }),
});

export type RecipeIdParams = z.infer<typeof recipeIdParamsSchema>;

export const RECIPES_MAX_PAGE = 10_000;
export const RECIPES_MAX_LIMIT = 12;

const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const optionalIdQuery = (message: string) =>
  z.preprocess(emptyToUndefined, idSchema(message).optional());

const intQuery = (max: number, defaultValue: number) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(max).default(defaultValue),
  );

export const recipesQuerySchema = z.object({
  categoryId: optionalIdQuery("Invalid category id"),
  areaId: optionalIdQuery("Invalid area id"),
  ingredientId: optionalIdQuery("Invalid ingredient id"),
  page: intQuery(RECIPES_MAX_PAGE, 1),
  limit: intQuery(RECIPES_MAX_LIMIT, RECIPES_MAX_LIMIT),
});

export type RecipesQuery = z.infer<typeof recipesQuerySchema>;

export const POPULAR_RECIPES_DEFAULT_LIMIT = 4;

export const popularRecipesQuerySchema = z.object({
  limit: intQuery(RECIPES_MAX_LIMIT, POPULAR_RECIPES_DEFAULT_LIMIT),
});

export type PopularRecipesQuery = z.infer<typeof popularRecipesQuerySchema>;

const refSchema = z.object({ id: z.string(), name: z.string() });

const ownerSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatar: z.string().nullable(),
});

export const recipeDetailsSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  instructions: z.string(),
  thumb: z.string().nullable(),
  time: z.number().int().nullable().openapi({ description: "Minutes" }),
  category: refSchema,
  area: refSchema.nullable(),
  owner: ownerSchema,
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
export const recipePreviewSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    preview: z.string().nullable(),
    owner: ownerSchema,
  })
  .openapi("RecipePreview");

export type RecipePreview = z.infer<typeof recipePreviewSchema>;

export const recipesPageSchema = z.object({
  data: z.array(recipePreviewSchema),
  pagination: z.object({
    total: z.number().int(),
    page: z.number().int(),
    totalPages: z.number().int(),
    perPage: z.number().int(),
  }),
});

export type RecipesPage = z.infer<typeof recipesPageSchema>;

export const popularRecipesSchema = z.object({
  data: z.array(recipePreviewSchema),
});

export type PopularRecipes = z.infer<typeof popularRecipesSchema>;
