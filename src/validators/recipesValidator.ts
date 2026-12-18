import { RECIPE_FIELD_LIMITS as LIMITS } from "../constants/recipes.ts";
import { z } from "./config.ts";

import { INVALID_USER_ID_MESSAGE } from "../constants/users.ts";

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

const paginationQuery = (defaultLimit: number) => ({
  page: intQuery(RECIPES_MAX_PAGE, 1),
  limit: intQuery(RECIPES_MAX_LIMIT, defaultLimit),
});

export const recipesQuerySchema = z.object({
  categoryId: optionalIdQuery("Invalid category id"),
  areaId: optionalIdQuery("Invalid area id"),
  ingredientId: optionalIdQuery("Invalid ingredient id"),
  ownerId: optionalIdQuery(INVALID_USER_ID_MESSAGE),
  ...paginationQuery(RECIPES_MAX_LIMIT),
});

export type RecipesQuery = z.infer<typeof recipesQuerySchema>;

export const USER_RECIPES_DEFAULT_LIMIT = 9;

export const userRecipesQuerySchema = z.object(
  paginationQuery(USER_RECIPES_DEFAULT_LIMIT),
);

export type UserRecipesQuery = z.infer<typeof userRecipesQuerySchema>;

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

const thumbSchema = z
  .string()
  .nullable()
  .openapi({ description: "Original photo URL, without transformations" });

const thumbPublicIdSchema = z.string().nullable().openapi({
  description:
    "Cloudinary public id of the photo: build a resized URL from it. null (seeded recipes, no photo): use thumb as is",
  example: "foodies/recipes/abc123",
});

export const recipeDetailsSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    instructions: z.string(),
    thumb: thumbSchema,
    thumbPublicId: thumbPublicIdSchema,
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
  })
  .openapi("RecipeDetails");

export type RecipeDetails = z.infer<typeof recipeDetailsSchema>;

export const favoriteResponseSchema = z.object({
  recipeId: z.string().openapi({ example: "6462a8f74c3d0ddd28897fcd" }),
});
export const recipePreviewSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    thumb: thumbSchema,
    thumbPublicId: thumbPublicIdSchema,
    owner: ownerSchema,
  })
  .openapi("RecipePreview");

export type RecipePreview = z.infer<typeof recipePreviewSchema>;

const paginationMetaSchema = z.object({
  total: z.number().int(),
  page: z.number().int(),
  totalPages: z.number().int(),
  perPage: z.number().int(),
});

export const recipesPageSchema = z.object({
  data: z.array(recipePreviewSchema),
  pagination: paginationMetaSchema,
});

export type RecipesPage = z.infer<typeof recipesPageSchema>;

export const userRecipePreviewSchema = recipePreviewSchema
  .omit({ owner: true })
  .openapi("UserRecipePreview");

export const userRecipesPageSchema = z
  .object({
    data: z.array(userRecipePreviewSchema),
    pagination: paginationMetaSchema,
  })
  .openapi("UserRecipesPage");

export type UserRecipesPage = z.infer<typeof userRecipesPageSchema>;

export const popularRecipesSchema = z.object({
  data: z.array(recipePreviewSchema),
});

export type PopularRecipes = z.infer<typeof popularRecipesSchema>;

// Blank strings and null mean "not set": multipart sends "" for empty inputs, JSON may send null.
const blankToUndefined = (value: unknown) =>
  value === null || (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;

const optionalBodyField = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToUndefined, schema.optional());

// Multipart sends ingredients as a JSON string, a JSON body sends an array.
// Invalid JSON is passed through so Zod reports "expected array" instead of a 500.
const parseJsonString = (value: unknown) => {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const maxLengthMessage = (field: string, max: number) =>
  `${field} must be at most ${max} characters`;

export const recipeIngredientInputSchema = z.object({
  id: idSchema("Invalid ingredient id"),
  measure: optionalBodyField(
    z
      .string()
      .trim()
      .max(LIMITS.MEASURE_MAX, maxLengthMessage("Measure", LIMITS.MEASURE_MAX)),
  ),
});

const titleField = z
  .string()
  .trim()
  .min(1, "Title is required")
  .max(LIMITS.TITLE_MAX, maxLengthMessage("Title", LIMITS.TITLE_MAX));

const descriptionField = z
  .string()
  .trim()
  .max(
    LIMITS.DESCRIPTION_MAX,
    maxLengthMessage("Description", LIMITS.DESCRIPTION_MAX),
  );

const instructionsField = z
  .string()
  .trim()
  .min(1, "Instructions are required")
  .max(
    LIMITS.INSTRUCTIONS_MAX,
    maxLengthMessage("Instructions", LIMITS.INSTRUCTIONS_MAX),
  );

const timeField = z.coerce
  .number()
  .int("Time must be a whole number of minutes")
  .min(LIMITS.TIME_MIN, `Time must be at least ${LIMITS.TIME_MIN} minute`)
  .max(LIMITS.TIME_MAX, `Time must be at most ${LIMITS.TIME_MAX} minutes`)
  .openapi({ description: "Minutes" });

const categoryIdField = idSchema("Invalid category id");
const areaIdField = idSchema("Invalid area id");

const ingredientsField = z.preprocess(
  parseJsonString,
  z
    .array(recipeIngredientInputSchema)
    .min(
      LIMITS.INGREDIENTS_MIN,
      `At least ${LIMITS.INGREDIENTS_MIN} ingredient is required`,
    )
    .max(
      LIMITS.INGREDIENTS_MAX,
      `At most ${LIMITS.INGREDIENTS_MAX} ingredients are allowed`,
    )
    .refine(
      (items) => new Set(items.map(({ id }) => id)).size === items.length,
      "Ingredients must not repeat",
    ),
);

export const createRecipeSchema = z.object({
  title: titleField,
  description: optionalBodyField(descriptionField),
  instructions: instructionsField,
  time: optionalBodyField(timeField),
  categoryId: categoryIdField,
  areaId: optionalBodyField(areaIdField),
  ingredients: ingredientsField,
});

export type CreateRecipeInput = z.infer<typeof createRecipeSchema>;

const blankToNull = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? null : value;

// PATCH: an absent field stays unchanged, null or a blank string clears a nullable column.
const clearableBodyField = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToNull, schema.nullable().optional());

// The current photo URL sent back by the form is ignored; the new photo comes as a file.
const thumbBodyValue = (value: unknown) =>
  typeof value === "string" && value.trim() !== ""
    ? undefined
    : blankToNull(value);

export const updateRecipeBodySchema = z.object({
  title: titleField.optional(),
  description: clearableBodyField(descriptionField),
  instructions: instructionsField.optional(),
  time: clearableBodyField(timeField),
  categoryId: categoryIdField.optional(),
  areaId: clearableBodyField(areaIdField),
  ingredients: ingredientsField.optional(),
  thumb: z.preprocess(thumbBodyValue, z.null().optional()),
});

// Express 5 leaves req.body undefined when a PATCH has no body.
export const updateRecipeSchema = z.preprocess(
  (value) => value ?? {},
  updateRecipeBodySchema,
);

export type UpdateRecipeInput = z.infer<typeof updateRecipeSchema>;
