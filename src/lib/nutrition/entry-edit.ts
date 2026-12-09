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

// The amount fields an entry is stored with, for adding and updating alike.
export interface EntryAmount {
  serving_label: string | null
  quantity: number
  grams: number
}

export interface StepperLimits {
  step: number
  min: number
  max: number
}

// Where a food sheet starts: a serving label (null = weighed) and its stored quantity.
export interface InitialAmount {
  serving?: string | null
  quantity?: number
}

// A food picked from search or a list; a recent food carries the amount it was last logged with.
export interface FoodPick extends InitialAmount {
  food: Food
}

const GRAMS_LIMITS: StepperLimits = { step: 10, min: 1, max: 5000 }
const SERVING_LIMITS: StepperLimits = { step: 0.5, min: 0.5, max: 50 }
const GRAMS_PER_STORED_QUANTITY = 100
const DEFAULT_GRAMS = 100

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10
}

function servingOption(label: string, grams: number): ServingOption {
  return { kind: 'serving', key: `serving:${label}`, label, text: label, grams }
}

// The count is also capped so count × serving grams stays within the 5,000 g an entry allows.
export function stepperLimits(option: ServingOption): StepperLimits {
  if (option.kind === 'grams') return GRAMS_LIMITS
  const { step, min, max } = SERVING_LIMITS
  const maxByWeight = Math.floor(GRAMS_LIMITS.max / option.grams / step) * step
  return { step, min, max: Math.max(min, Math.min(max, maxByWeight)) }
}

function clampEdit(edit: EntryEdit): EntryEdit {
  const { min, max } = stepperLimits(edit.option)
  return { ...edit, amount: Math.min(max, Math.max(min, edit.amount)) }
}

// Labels are de-duplicated: a catalogue food can list the same label twice.
function namedServingOptions(food: Food): ServingOption[] {
  const labels = new Set<string>()
  const named: ServingOption[] = []
  for (const serving of food.servings) {
    if (labels.has(serving.label)) continue
    labels.add(serving.label)
    named.push(servingOption(serving.label, serving.grams))
  }
  return named
}

export function servingOptionsForFood(food: Food): ServingOption[] {
  return [...namedServingOptions(food), GRAMS_OPTION]
}

// The entry's own serving stays selectable even if the food no longer lists it.
export function servingOptionsFor(food: Food, entry: FoodLogEntry): ServingOption[] {
  const named = namedServingOptions(food)
  const { serving_label: label, grams } = entry
  const isMissing = label !== null && grams !== null && !named.some(option => option.text === label)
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

// One of the food's first serving, or 100 g when it lists none.
function defaultFoodEdit(options: ServingOption[]): EntryEdit {
  const firstServing = options.find(option => option.kind === 'serving')
  return firstServing ? { option: firstServing, amount: 1 } : { option: GRAMS_OPTION, amount: DEFAULT_GRAMS }
}

// A serving the food no longer lists falls back to the default rather than guessing its weight.
export function initialFoodEdit(options: ServingOption[], { serving, quantity }: InitialAmount = {}): EntryEdit {
  if (serving === null) {
    const grams = quantity !== undefined ? roundToOneDecimal(quantity * GRAMS_PER_STORED_QUANTITY) : DEFAULT_GRAMS
    return clampEdit({ option: GRAMS_OPTION, amount: grams })
  }
  const match = options.find(option => option.kind === 'serving' && option.label === serving)
  if (match && quantity !== undefined) return clampEdit({ option: match, amount: quantity })
  return defaultFoodEdit(options)
}

export function editGrams(edit: EntryEdit): number {
  return edit.option.kind === 'grams' ? edit.amount : edit.amount * edit.option.grams
}

// A tap on another serving means one of it ("1 katori", not the bowl's weight in katoris).
// To or from grams keeps the weight about the same: whole grams, or servings snapped to the 0.5 grid.
export function switchServing(edit: EntryEdit, option: ServingOption): EntryEdit {
  if (option.key === edit.option.key) return edit
  if (edit.option.kind === 'serving' && option.kind === 'serving') return clampEdit({ option, amount: 1 })
  const grams = editGrams(edit)
  const { step } = stepperLimits(option)
  const raw = option.kind === 'grams' ? grams : grams / option.grams
  const snapped = option.kind === 'grams' ? Math.round(raw) : Math.round(raw / step) * step
  return clampEdit({ option, amount: snapped })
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

export function entryAmount(edit: EntryEdit): EntryAmount {
  if (edit.option.kind === 'grams') {
    return { serving_label: null, quantity: edit.amount / GRAMS_PER_STORED_QUANTITY, grams: edit.amount }
  }
  return { serving_label: edit.option.label, quantity: edit.amount, grams: editGrams(edit) }
}

export function entryUpdateInput(entry: FoodLogEntry, food: Food | null, edit: EntryEdit): UpdateEntryInput {
  if (food) return { id: entry.id, ...entryAmount(edit) }
  // Quick adds have no grams; the server ignores grams when food_id is null, but the schema needs a positive number.
  const grams = entry.grams !== null ? entry.grams * (edit.amount / entry.quantity) : edit.amount
  return { id: entry.id, serving_label: entry.serving_label, quantity: edit.amount, grams }
}
