import { macrosForGrams } from './macros'
import type { Food, FoodLogEntry, FoodSource, Meal } from '@/types/nutrition'

export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snacks: 'Snacks',
  dinner: 'Dinner',
}

// A null serving_label means the entry was weighed in grams; quick-add entries have neither.
export function entryServingText(entry: Pick<FoodLogEntry, 'serving_label' | 'quantity' | 'grams'>): string | null {
  if (entry.serving_label) return `${entry.quantity} × ${entry.serving_label}`
  if (entry.grams !== null) return `${Math.round(entry.grams)} g`
  return null
}

// Where a food came from matters more than whether it was verified: a lifter's own food is never checked.
const SOURCE_BADGES: Partial<Record<FoodSource, string>> = {
  user: 'My food',
  off: 'Open Food Facts',
}

export function foodBadge(food: Pick<Food, 'source' | 'is_verified'>): string | null {
  return SOURCE_BADGES[food.source] ?? (food.is_verified ? 'Verified' : null)
}

export interface FoodServingHint {
  label: string
  kcal: number
}

// The first serving is the one people usually eat; a food with none is shown per 100 g.
export function foodServingHint(food: Food): FoodServingHint {
  const [serving] = food.servings
  if (!serving) return { label: '100 g', kcal: Math.round(food.kcal) }
  return { label: serving.label, kcal: macrosForGrams(food, serving.grams).kcal }
}
