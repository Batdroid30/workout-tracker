import { macrosForGrams } from './macros'
import type { Food, FoodLogEntry, FoodSource, Meal } from '@/types/nutrition'

export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snacks: 'Snacks',
  dinner: 'Dinner',
}

const SINGLE_UNIT_PREFIX = '1 '

// "1 roti" counts in rotis, so 2 of them read "2 roti"; other labels ("Small bowl") read "2 × Small bowl".
function servingCountText(quantity: number, label: string): string {
  if (label.startsWith(SINGLE_UNIT_PREFIX)) return `${quantity} ${label.slice(SINGLE_UNIT_PREFIX.length)}`
  return `${quantity} × ${label}`
}

// A null serving_label means the entry was weighed in grams; quick-add entries have neither.
export function entryServingText(entry: Pick<FoodLogEntry, 'serving_label' | 'quantity' | 'grams'>): string | null {
  if (entry.serving_label) return servingCountText(entry.quantity, entry.serving_label)
  if (entry.grams !== null) return `${Math.round(entry.grams)} g`
  return null
}

// Snapshots written by log_saved_meal aren't rounded, so every kcal on screen goes through here.
export function formatKcal(kcal: number): string {
  return Math.round(kcal).toLocaleString('en-GB')
}

export function formatGrams(grams: number): string {
  return grams.toLocaleString('en-GB', { maximumFractionDigits: 1 })
}

export function formatProtein(proteinG: number): string {
  return `${formatGrams(proteinG)} g protein`
}

// A null target means body stats are missing, so the total stands alone.
export function kcalAgainstTarget(kcal: number, target: number | null): string {
  if (target === null) return `${formatKcal(kcal)} kcal`
  return `${formatKcal(kcal)} / ${formatKcal(target)} kcal`
}

export function proteinAgainstTarget(proteinG: number, target: number | null): string {
  if (target === null) return formatProtein(proteinG)
  return `${formatGrams(proteinG)} / ${formatProtein(target)}`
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

// Required attribution for the seeded catalogue, shown wherever its foods are browsed
// (see the spec's data-source table).
export const DATA_CREDIT = 'Food data: Indian Nutrient Databank (INDB), ICMR-NIN IFCT 2017, USDA FoodData Central.'

// Add food also lists scanned products, which come from Open Food Facts (ODbL).
export const ADD_FOOD_CREDIT = 'Food data: Indian Nutrient Databank (INDB), ICMR-NIN IFCT 2017, USDA FoodData Central, Open Food Facts.'
