// Mirrors the nutrition diary tables (migration 20261206120000_nutrition_diary.sql).

// Listed in the order the diary shows them.
export const MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'] as const
export type Meal = typeof MEALS[number]

// indb / usda are the seeded catalogue; user and off (Open Food Facts) are a lifter's own foods.
export type FoodSource = 'indb' | 'usda' | 'user' | 'off'

export interface Macros {
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
}

export interface FoodServing {
  id: string
  label: string
  grams: number
}

// Macros are per 100 g. created_by is null for shared catalogue foods.
export interface Food extends Macros {
  id: string
  name: string
  aliases: string[]
  source: FoodSource
  is_verified: boolean
  created_by: string | null
  fiber_g: number | null
  servings: FoodServing[]
}

// alreadySaved: the barcode was already on one of the lifter's foods, so that food came back instead.
export interface CreatedFood {
  food: Food
  alreadySaved: boolean
}

// Macros are the snapshot taken at log time, for the whole entry (not per 100 g).
// food_id is null for quick add, or once the food has been deleted.
export interface FoodLogEntry extends Macros {
  id: string
  logged_on: string
  meal: Meal
  food_id: string | null
  name: string
  serving_label: string | null
  quantity: number
  grams: number | null
}

export interface SavedMealItem {
  id: string
  food: Food
  serving_label: string | null
  quantity: number
  grams: number
  position: number
}

export interface SavedMeal {
  id: string
  name: string
  items: SavedMealItem[]
}
