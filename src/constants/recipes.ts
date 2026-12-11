export const RECIPE_NOT_FOUND_MESSAGE = "Recipe not found";
export const FAVORITE_ALREADY_EXISTS_MESSAGE = "Recipe is already in favorites";
export const FAVORITE_NOT_FOUND_MESSAGE = "Recipe is not in favorites";
export const RECIPE_FORBIDDEN_MESSAGE = "You can only modify your own recipes";
export const CATEGORY_NOT_FOUND_MESSAGE = "Category not found";
export const AREA_NOT_FOUND_MESSAGE = "Area not found";
export const INGREDIENT_NOT_FOUND_MESSAGE = "Ingredient not found";
export const NOTHING_TO_UPDATE_MESSAGE = "Nothing to update";
export const THUMB_CONFLICT_MESSAGE =
  "Send either a new photo or an empty thumb to remove the photo, not both";

export const RECIPE_FIELD_LIMITS = {
  TITLE_MAX: 100,
  DESCRIPTION_MAX: 200,
  INSTRUCTIONS_MAX: 1000,
  TIME_MIN: 1,
  TIME_MAX: 600,
  INGREDIENTS_MIN: 1,
  INGREDIENTS_MAX: 30,
  MEASURE_MAX: 50,
} as const;
