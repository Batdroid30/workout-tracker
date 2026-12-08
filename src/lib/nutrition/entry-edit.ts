import { gramsFor, macrosForGrams } from './macros'
import type { UpdateEntryInput } from './schemas'
import type { Food, FoodLogEntry, Macros } from '@/types/nutrition'

// label null means "weighed in grams". Grams are edited in 100 g units so the
// 0.5-step quantity stepper stays inside the quantity cap of 50 (= 5,000 g, the grams cap).
export interface ServingOption {
  label: string | null
  text: string
  grams: number
}

export const PER_100G_OPTION: ServingOption = { label: null, text: '100 g', grams: 100 }

export interface EntryEdit {
  option: ServingOption
  quantity: number
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10
}

// Keeps the entry's own serving selectable even if the food no longer lists it.
export function servingOptionsFor(food: Food, entry: FoodLogEntry): ServingOption[] {
  const named = food.servings.map(serving => ({ label: serving.label, text: serving.label, grams: serving.grams }))
  const { serving_label: label, grams } = entry
  if (label === null || grams === null || named.some(option => option.label === label)) {
    return [...named, PER_100G_OPTION]
  }
  return [...named, { label, text: label, grams: grams / entry.quantity }, PER_100G_OPTION]
}

// Grams-mode quantity comes from grams, not the stored quantity, so either storage convention opens correctly.
// With no options (no food to recompute from) the quantity just scales the snapshot.
export function initialEntryEdit(entry: FoodLogEntry, options: ServingOption[]): EntryEdit {
  if (options.length === 0) return { option: PER_100G_OPTION, quantity: entry.quantity }
  const match = options.find(option => option.label !== null && option.label === entry.serving_label)
  if (match) return { option: match, quantity: entry.quantity }
  const quantity = entry.grams !== null ? roundToOneDecimal(entry.grams / PER_100G_OPTION.grams) : 1
  return { option: PER_100G_OPTION, quantity }
}

// Mirrors the server: food entries recompute from the food, others scale their snapshot.
export function previewEntryMacros(entry: FoodLogEntry, food: Food | null, edit: EntryEdit): Macros {
  if (food) return macrosForGrams(food, gramsFor(edit.quantity, edit.option.grams))
  const scale = edit.quantity / entry.quantity
  return {
    kcal: Math.round(entry.kcal * scale),
    protein_g: roundToOneDecimal(entry.protein_g * scale),
    carbs_g: roundToOneDecimal(entry.carbs_g * scale),
    fat_g: roundToOneDecimal(entry.fat_g * scale),
  }
}

export function entryUpdateInput(entry: FoodLogEntry, food: Food | null, edit: EntryEdit): UpdateEntryInput {
  if (food) {
    return {
      id: entry.id,
      serving_label: edit.option.label,
      quantity: edit.quantity,
      grams: gramsFor(edit.quantity, edit.option.grams),
    }
  }
  // Quick adds have no grams; the server ignores grams when food_id is null, but the schema needs a positive number.
  const grams = entry.grams !== null ? entry.grams * (edit.quantity / entry.quantity) : edit.quantity
  return { id: entry.id, serving_label: entry.serving_label, quantity: edit.quantity, grams }
}
