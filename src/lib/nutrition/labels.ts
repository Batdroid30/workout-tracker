import type { FoodLogEntry, Meal } from '@/types/nutrition'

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
