import { macrosForGrams } from './macros'
import type { UpdateEntryInput } from './schemas'
import type { Food, FoodLogEntry, Macros } from '@/types/nutrition'

// "grams" edits the weight directly; "serving" edits a count of the serving.
// Weighed entries are stored as serving_label null with quantity = grams / 100.
export type ServingOption =
  | { kind: 'grams'; key: 'grams'; text: string }
  | { kind: 'serving'; key: string; label: string | null; text: string; grams: number }

export const GRAMS_OPTION: ServingOption = { kind: 'grams', key: 'grams', text: 'Grams' }

// amount is grams for the grams option, otherwise a count of the serving.
export interface EntryEdit {
  option: ServingOption
  amount: number
}

export interface StepperLimits {
  step: number
  min: number
  max: number
}

const GRAMS_LIMITS: StepperLimits = { step: 10, min: 1, max: 5000 }
const SERVING_LIMITS: StepperLimits = { step: 0.5, min: 0.5, max: 50 }
const GRAMS_PER_STORED_QUANTITY = 100

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10
}

function servingOption(label: string, grams: number): ServingOption {
  return { kind: 'serving', key: `serving:${label}`, label, text: label, grams }
}

export function stepperLimits(option: ServingOption): StepperLimits {
  return option.kind === 'grams' ? GRAMS_LIMITS : SERVING_LIMITS
}

// Labels are de-duplicated, and the entry's own serving stays selectable even if the food no longer lists it.
export function servingOptionsFor(food: Food, entry: FoodLogEntry): ServingOption[] {
  const labels = new Set<string>()
  const named: ServingOption[] = []
  for (const serving of food.servings) {
    if (labels.has(serving.label)) continue
    labels.add(serving.label)
    named.push(servingOption(serving.label, serving.grams))
  }
  const { serving_label: label, grams } = entry
  const isMissing = label !== null && grams !== null && !labels.has(label)
  const kept = isMissing ? [servingOption(label, grams / entry.quantity)] : []
  return [...named, ...kept, GRAMS_OPTION]
}

// With no options there is no food to recompute from, so the stored quantity scales the snapshot.
export function initialEntryEdit(entry: FoodLogEntry, options: ServingOption[]): EntryEdit {
  if (options.length === 0) {
    const grams = entry.grams !== null ? entry.grams / entry.quantity : 0
    return { option: servingOption(entry.serving_label ?? 'Serving', grams), amount: entry.quantity }
  }
  const match = options.find(option => option.kind === 'serving' && option.label === entry.serving_label)
  if (match) return { option: match, amount: entry.quantity }
  const grams = entry.grams ?? entry.quantity * GRAMS_PER_STORED_QUANTITY
  return { option: GRAMS_OPTION, amount: roundToOneDecimal(grams) }
}

export function editGrams(edit: EntryEdit): number {
  return edit.option.kind === 'grams' ? edit.amount : edit.amount * edit.option.grams
}

// Switching keeps the weight about the same: grams round to whole grams, servings snap to the 0.5 grid.
export function switchServing(edit: EntryEdit, option: ServingOption): EntryEdit {
  const grams = editGrams(edit)
  const { min, max, step } = stepperLimits(option)
  const raw = option.kind === 'grams' ? grams : grams / option.grams
  const snapped = option.kind === 'grams' ? Math.round(raw) : Math.round(raw / step) * step
  return { option, amount: Math.min(max, Math.max(min, snapped)) }
}

// Mirrors the server: food entries recompute from the food, others scale their snapshot.
export function previewEntryMacros(entry: FoodLogEntry, food: Food | null, edit: EntryEdit): Macros {
  if (food) return macrosForGrams(food, editGrams(edit))
  const scale = edit.amount / entry.quantity
  return {
    kcal: Math.round(entry.kcal * scale),
    protein_g: roundToOneDecimal(entry.protein_g * scale),
    carbs_g: roundToOneDecimal(entry.carbs_g * scale),
    fat_g: roundToOneDecimal(entry.fat_g * scale),
  }
}

export function entryUpdateInput(entry: FoodLogEntry, food: Food | null, edit: EntryEdit): UpdateEntryInput {
  if (food && edit.option.kind === 'grams') {
    return { id: entry.id, serving_label: null, quantity: edit.amount / GRAMS_PER_STORED_QUANTITY, grams: edit.amount }
  }
  if (food && edit.option.kind === 'serving') {
    return { id: entry.id, serving_label: edit.option.label, quantity: edit.amount, grams: editGrams(edit) }
  }
  // Quick adds have no grams; the server ignores grams when food_id is null, but the schema needs a positive number.
  const grams = entry.grams !== null ? entry.grams * (edit.amount / entry.quantity) : edit.amount
  return { id: entry.id, serving_label: entry.serving_label, quantity: edit.amount, grams }
}
