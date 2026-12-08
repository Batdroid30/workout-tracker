import type { SavedMealInput } from './schemas'
import type { FoodLogEntry } from '@/types/nutrition'

type SavedMealItemInput = SavedMealInput['items'][number]

// Quick adds and entries whose food was deleted have nothing to re-log from, so they're left out.
export function savableMealItems(entries: readonly FoodLogEntry[]): SavedMealItemInput[] {
  return entries.flatMap(entry => {
    if (entry.food_id === null || entry.grams === null) return []
    return [{ food_id: entry.food_id, serving_label: entry.serving_label, quantity: entry.quantity, grams: entry.grams }]
  })
}
