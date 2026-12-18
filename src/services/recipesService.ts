import createHttpError from "http-errors";

import prisma from "../../prisma/client.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import {
  AREA_NOT_FOUND_MESSAGE,
  CATEGORY_NOT_FOUND_MESSAGE,
  FAVORITE_ALREADY_EXISTS_MESSAGE,
  FAVORITE_NOT_FOUND_MESSAGE,
  INGREDIENT_NOT_FOUND_MESSAGE,
  RECIPE_FORBIDDEN_MESSAGE,
  RECIPE_NOT_FOUND_MESSAGE,
} from "../constants/recipes.ts";
import { buildPaginationMeta, getSkip } from "../utils/pagination.ts";
import { deleteFromCloudinary, uploadToCloudinary } from "./cloudinary.ts";
import type {
  CreateRecipeInput,
  PopularRecipes,
  PopularRecipesQuery,
  RecipeDetails,
  RecipesPage,
  RecipesQuery,
  UpdateRecipeInput,
  UserRecipesPage,
  UserRecipesQuery,
} from "../validators/recipesValidator.ts";

import { USER_NOT_FOUND_MESSAGE } from "../constants/users.ts";

const recipeDetailsSelect = {
  id: true,
  title: true,
  description: true,
  instructions: true,
  thumb: true,
  thumbPublicId: true,
  time: true,
  category: { select: { id: true, name: true } },
  area: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true, avatar: true } },
  ingredients: {
    select: {
      measure: true,
      ingredient: { select: { id: true, name: true, img: true } },
    },
  },
} satisfies Prisma.RecipeSelect;

type RecipeDetailsRow = Prisma.RecipeGetPayload<{
  select: typeof recipeDetailsSelect;
}>;

const toRecipeDetails = ({
  ingredients,
  ...rest
}: RecipeDetailsRow): RecipeDetails => ({
  ...rest,
  ingredients: ingredients.map(({ measure, ingredient }) => ({
    ...ingredient,
    measure,
  })),
});

export const getRecipeById = async (
  id: string,
): Promise<RecipeDetails | null> => {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: recipeDetailsSelect,
  });

  return recipe && toRecipeDetails(recipe);
};

const assertRecipeExists = async (id: string) => {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!recipe) {
    throw createHttpError(404, RECIPE_NOT_FOUND_MESSAGE);
  }
};

export const addFavorite = async (userId: string, recipeId: string) => {
  await assertRecipeExists(recipeId);

  try {
    await prisma.favorite.create({ data: { userId, recipeId } });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw createHttpError(409, FAVORITE_ALREADY_EXISTS_MESSAGE);
    }
    throw error;
  }
};

export const removeFavorite = async (userId: string, recipeId: string) => {
  const { count } = await prisma.favorite.deleteMany({
    where: { userId, recipeId },
  });

  if (count === 0) {
    await assertRecipeExists(recipeId);
    throw createHttpError(404, FAVORITE_NOT_FOUND_MESSAGE);
  }
};

export const getOwnedRecipe = async (id: string, userId: string) => {
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    select: { id: true, ownerId: true, thumbPublicId: true, previewPublicId: true },
  });

  if (!recipe) {
    throw createHttpError(404, RECIPE_NOT_FOUND_MESSAGE);
  }

  if (recipe.ownerId !== userId) {
    throw createHttpError(403, RECIPE_FORBIDDEN_MESSAGE);
  }

  return recipe;
};

export const deleteRecipe = async (id: string, userId: string) => {
  const { thumbPublicId, previewPublicId } = await getOwnedRecipe(id, userId);

  await prisma.recipe.delete({ where: { id } });
  await deleteFromCloudinary(thumbPublicId);
  if (previewPublicId && previewPublicId !== thumbPublicId) {
    await deleteFromCloudinary(previewPublicId);
  }
};

export const recipePreviewSelect = {
  id: true,
  title: true,
  description: true,
  thumb: true,
  thumbPublicId: true,
  owner: { select: { id: true, name: true, avatar: true } },
} satisfies Prisma.RecipeSelect;

const exists = { id: true } as const;

const assertFiltersExist = async ({
  categoryId,
  areaId,
  ingredientId,
  ownerId,
}: {
  categoryId?: string;
  areaId?: string | null;
  ingredientId?: string;
  ownerId?: string;
}) => {
  const [category, area, ingredient, owner] = await Promise.all([
    categoryId &&
      prisma.category.findUnique({ where: { id: categoryId }, select: exists }),
    areaId && prisma.area.findUnique({ where: { id: areaId }, select: exists }),
    ingredientId &&
      prisma.ingredient.findUnique({
        where: { id: ingredientId },
        select: exists,
      }),
    ownerId &&
      prisma.user.findUnique({
        where: { id: ownerId },
        select: exists,
      }),
  ]);

  if (categoryId && !category) {
    throw createHttpError(400, CATEGORY_NOT_FOUND_MESSAGE);
  }

  if (areaId && !area) {
    throw createHttpError(400, AREA_NOT_FOUND_MESSAGE);
  }

  if (ingredientId && !ingredient) {
    throw createHttpError(400, INGREDIENT_NOT_FOUND_MESSAGE);
  }

  if (ownerId && !owner) {
    throw createHttpError(400, USER_NOT_FOUND_MESSAGE);
  }
};

const assertIngredientsExist = async (ids: string[]) => {
  const found = await prisma.ingredient.findMany({
    where: { id: { in: ids } },
    select: exists,
  });

  if (found.length === ids.length) return;

  const foundIds = new Set(found.map(({ id }) => id));
  const missing = ids.filter((id) => !foundIds.has(id));

  throw createHttpError(
    400,
    `${INGREDIENT_NOT_FOUND_MESSAGE}: ${missing.join(", ")}`,
  );
};

export const createRecipe = async (
  ownerId: string,
  { ingredients, ...fields }: CreateRecipeInput,
  filePath?: string,
): Promise<RecipeDetails> => {
  await Promise.all([
    assertFiltersExist({
      categoryId: fields.categoryId,
      areaId: fields.areaId,
    }),
    assertIngredientsExist(ingredients.map(({ id }) => id)),
  ]);

  const image = filePath ? await uploadToCloudinary(filePath, "recipes") : null;

  try {
    const recipe = await prisma.recipe.create({
      data: {
        ...fields,
        ownerId,
        thumb: image?.url ?? null,
        thumbPublicId: image?.publicId ?? null,
        ingredients: {
          create: ingredients.map(({ id, measure }) => ({
            ingredientId: id,
            measure,
          })),
        },
      },
      select: recipeDetailsSelect,
    });

    return toRecipeDetails(recipe);
  } catch (error) {
    if (image) await deleteFromCloudinary(image.publicId);
    throw error;
  }
};

export const updateRecipe = async (
  id: string,
  userId: string,
  { ingredients, thumb, ...fields }: UpdateRecipeInput,
  filePath?: string,
): Promise<RecipeDetails> => {
  const current = await getOwnedRecipe(id, userId);

  await Promise.all([
    assertFiltersExist({
      categoryId: fields.categoryId,
      areaId: fields.areaId,
    }),
    ingredients && assertIngredientsExist(ingredients.map(({ id }) => id)),
  ]);

  const image = filePath ? await uploadToCloudinary(filePath, "recipes") : null;
  const clearThumb = thumb === null;

  let recipe: RecipeDetailsRow;
  try {
    recipe = await prisma.recipe.update({
      where: { id },
      data: {
        ...fields,
        ...(image && { thumb: image.url, thumbPublicId: image.publicId }),
        ...(clearThumb && { thumb: null, thumbPublicId: null }),
        ...(ingredients && {
          ingredients: {
            deleteMany: {},
            create: ingredients.map(({ id, measure }) => ({
              ingredientId: id,
              measure,
            })),
          },
        }),
      },
      select: recipeDetailsSelect,
    });
  } catch (error) {
    if (image) await deleteFromCloudinary(image.publicId);
    throw error;
  }

  if (image || clearThumb) await deleteFromCloudinary(current.thumbPublicId);

  return toRecipeDetails(recipe);
};

export const findRecipes = async ({
  categoryId,
  areaId,
  ingredientId,
  ownerId,
  page,
  limit,
}: RecipesQuery): Promise<RecipesPage> => {
  const where: Prisma.RecipeWhereInput = {
    categoryId,
    areaId,
    ownerId,
    ...(ingredientId && { ingredients: { some: { ingredientId } } }),
  };

  const [total, rows] = await Promise.all([
    prisma.recipe.count({ where }),
    prisma.recipe.findMany({
      where,
      select: recipePreviewSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: getSkip(page, limit),
      take: limit,
    }),
  ]);

  // Any match proves every filter exists, so the lookups run only for empty results.
  if (total === 0) {
    await assertFiltersExist({ categoryId, areaId, ingredientId, ownerId });
  }

  return {
    data: rows,
    pagination: buildPaginationMeta(total, page, limit),
  };
};

export const findPopularRecipes = async ({
  limit,
}: PopularRecipesQuery): Promise<PopularRecipes> => {
  const rows = await prisma.recipe.findMany({
    select: recipePreviewSelect,
    orderBy: [{ favoritedBy: { _count: "desc" } }, { id: "asc" }],
    take: limit,
  });

  return { data: rows };
};

const userRecipePreviewSelect = {
  id: true,
  title: true,
  description: true,
  thumb: true,
  thumbPublicId: true,
} satisfies Prisma.RecipeSelect;

export const findOwnRecipes = async (
  ownerId: string,
  { page, limit }: UserRecipesQuery,
): Promise<UserRecipesPage> => {
  const where: Prisma.RecipeWhereInput = { ownerId };

  const [total, rows] = await Promise.all([
    prisma.recipe.count({ where }),
    prisma.recipe.findMany({
      where,
      select: userRecipePreviewSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: getSkip(page, limit),
      take: limit,
    }),
  ]);

  return { data: rows, pagination: buildPaginationMeta(total, page, limit) };
};

export const findFavoriteRecipes = async (
  userId: string,
  { page, limit }: UserRecipesQuery,
): Promise<UserRecipesPage> => {
  const where: Prisma.FavoriteWhereInput = { userId };

  const [total, rows] = await Promise.all([
    prisma.favorite.count({ where }),
    prisma.favorite.findMany({
      where,
      select: { recipe: { select: userRecipePreviewSelect } },
      orderBy: [{ createdAt: "desc" }, { recipeId: "desc" }],
      skip: getSkip(page, limit),
      take: limit,
    }),
  ]);

  return {
    data: rows.map(({ recipe }) => recipe),
    pagination: buildPaginationMeta(total, page, limit),
  };
};
