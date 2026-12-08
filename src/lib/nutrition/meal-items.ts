import { macrosForGrams, sumMacros } from './macros'
import type { SavedMealInput } from './schemas'
import type { FoodLogEntry, Macros, SavedMeal } from '@/types/nutrition'

type SavedMealItemInput = SavedMealInput['items'][number]

// Quick adds and entries whose food was deleted have nothing to re-log from, so they're left out.
export function savableMealItems(entries: readonly FoodLogEntry[]): SavedMealItemInput[] {
  return entries.flatMap(entry => {
    if (entry.food_id === null || entry.grams === null) return []
    return [{ food_id: entry.food_id, serving_label: entry.serving_label, quantity: entry.quantity, grams: entry.grams }]
  })
}

// Recomputed from each food at the item's grams, so an edited food shows its current values.
export function savedMealMacros(meal: SavedMeal): Macros {
  return sumMacros(meal.items.map(item => macrosForGrams(item.food, item.grams)))
}
