import { macrosForGrams, sumMacros } from './macros'
import { MAX_SAVED_MEAL_ITEMS, type SavedMealInput } from './schemas'
import type { EntryAmount } from './entry-edit'
import type { Food, FoodLogEntry, Macros, SavedMeal, SavedMealItem } from '@/types/nutrition'

type SavedMealItemInput = SavedMealInput['items'][number]

// A saved meal item while the editor has it; key is the stored item's id, or a fresh one for an added food.
export interface MealDraftItem extends EntryAmount {
  key: string
  food: Food
}

// Quick adds and entries whose food was deleted have nothing to re-log from, so they're left out.
export function savableMealItems(entries: readonly FoodLogEntry[]): SavedMealItemInput[] {
  return entries.flatMap(entry => {
    if (entry.food_id === null || entry.grams === null) return []
    return [{ food_id: entry.food_id, serving_label: entry.serving_label, quantity: entry.quantity, grams: entry.grams }]
  })
}

// Recomputed from each food at the item's grams, so an edited food shows its current values.
export function mealItemsMacros(items: readonly Pick<SavedMealItem, 'food' | 'grams'>[]): Macros {
  return sumMacros(items.map(item => macrosForGrams(item.food, item.grams)))
}

export function savedMealMacros(meal: SavedMeal): Macros {
  return mealItemsMacros(meal.items)
}

export function draftItemsFromMeal(meal: SavedMeal | null): MealDraftItem[] {
  if (!meal) return []
  return meal.items.map(({ id, food, serving_label, quantity, grams }) => ({ key: id, food, serving_label, quantity, grams }))
}

export function moveDraftItem(items: readonly MealDraftItem[], from: number, to: number): MealDraftItem[] {
  if (to < 0 || to >= items.length) return [...items]
  const next = [...items]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

export function updateDraftItem(items: readonly MealDraftItem[], key: string, amount: EntryAmount): MealDraftItem[] {
  return items.map(item => (item.key === key ? { ...item, ...amount } : item))
}

export function canAddDraftItem(items: readonly MealDraftItem[]): boolean {
  return items.length < MAX_SAVED_MEAL_ITEMS
}

export function canSaveMealDraft(name: string, items: readonly MealDraftItem[]): boolean {
  return name.trim().length > 0 && items.length > 0
}

// Item order is the save order: the server stores each item's index as its position.
export function savedMealInputFromDraft(name: string, items: readonly MealDraftItem[]): SavedMealInput {
  return {
    name: name.trim(),
    items: items.map(({ food, serving_label, quantity, grams }) => ({ food_id: food.id, serving_label, quantity, grams })),
  }
}
