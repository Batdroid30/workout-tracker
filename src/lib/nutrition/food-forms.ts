import {
  CreateFoodSchema,
  QuickAddSchema,
  TargetOverridesSchema,
  type CreateFoodInput,
  type QuickAddInput,
  type TargetOverridesInput,
} from './schemas'
import type { ActionResult } from './action-result'
import type { BarcodeLookup } from './barcode'
import type { OffDraft } from './open-food-facts'
import type { Meal } from '@/types/nutrition'

// Form fields hold the raw text the lifter typed; these turn them into validated action input.
export interface QuickAddFields {
  label: string
  kcal: string
  protein: string
  carbs: string
  fat: string
}

export interface CreateFoodFields {
  name: string
  basis: CreateFoodInput['basis']
  servingLabel: string
  servingGrams: string
  kcal: string
  protein: string
  carbs: string
  fat: string
}

export interface DiaryTarget {
  date: string
  meal: Meal
}

// Blank means "not given"; anything else that isn't a number becomes NaN and fails the schema.
function parseNumber(text: string): number | undefined {
  const trimmed = text.trim()
  return trimmed === '' ? undefined : Number(trimmed)
}

function parseText(text: string): string | undefined {
  const trimmed = text.trim()
  return trimmed === '' ? undefined : trimmed
}

// Null while the form can't be submitted: no calories, or a value outside the schema's limits.
export function quickAddInput(fields: QuickAddFields, { date, meal }: DiaryTarget): QuickAddInput | null {
  const result = QuickAddSchema.safeParse({
    logged_on: date,
    meal,
    name: parseText(fields.label),
    kcal: parseNumber(fields.kcal),
    protein_g: parseNumber(fields.protein),
    carbs_g: parseNumber(fields.carbs),
    fat_g: parseNumber(fields.fat),
  })
  return result.success ? result.data : null
}

export interface TargetOverrideFields {
  calories: string
  protein: string
}

// A blank field saves null, which hands that target back to the calculation.
export function targetOverridesInput(fields: TargetOverrideFields): ActionResult<TargetOverridesInput> {
  const result = TargetOverridesSchema.safeParse({
    calorie_target_override: parseNumber(fields.calories) ?? null,
    protein_target_override: parseNumber(fields.protein) ?? null,
  })
  if (result.success) return { success: true, data: result.data }
  return { success: false, error: result.error.issues[0]?.message ?? 'Check the values and try again.' }
}

// Half a serving can't be saved, and dropping it silently would lose what the lifter typed.
export function hasPartialServing(fields: Pick<CreateFoodFields, 'servingLabel' | 'servingGrams'>): boolean {
  const hasLabel = parseText(fields.servingLabel) !== undefined
  const hasGrams = parseText(fields.servingGrams) !== undefined
  return hasLabel !== hasGrams
}

// Blank macros count as zero; a serving needs both its label and weight, or neither.
export function createFoodInput(fields: CreateFoodFields): CreateFoodInput | null {
  if (hasPartialServing(fields)) return null
  const servingLabel = parseText(fields.servingLabel)
  const servingGrams = parseNumber(fields.servingGrams)
  const hasServing = servingLabel !== undefined && servingGrams !== undefined
  const result = CreateFoodSchema.safeParse({
    name: parseText(fields.name),
    basis: fields.basis,
    ...(hasServing && { serving_label: servingLabel, serving_grams: servingGrams }),
    kcal: parseNumber(fields.kcal),
    protein_g: parseNumber(fields.protein) ?? 0,
    carbs_g: parseNumber(fields.carbs) ?? 0,
    fat_g: parseNumber(fields.fat) ?? 0,
  })
  return result.success ? result.data : null
}

// ── Scanned foods ────────────────────────────────────────────────────────────

export interface FoodPrefill {
  fields: CreateFoodFields
  barcode: string
  fromOff: boolean
  missing: OffDraft['missing']
}

const NUTRIENT_FIELDS = ['kcal', 'protein', 'carbs', 'fat', 'servingGrams'] as const

// Labels print one decimal; OFF often stores computed values like 23.333333.
function oneDecimal(value: number): string {
  return String(Math.round(value * 10) / 10)
}

export function fieldsFromOffDraft(draft: OffDraft): CreateFoodFields {
  return {
    name: draft.name,
    basis: 'per100g',
    servingLabel: draft.serving?.label ?? '',
    servingGrams: draft.serving ? oneDecimal(draft.serving.grams) : '',
    kcal: oneDecimal(draft.kcal),
    protein: oneDecimal(draft.protein_g),
    carbs: oneDecimal(draft.carbs_g),
    fat: oneDecimal(draft.fat_g),
  }
}

// Compared as numbers, so retyping "70" as "70.0" doesn't take the Open Food Facts label away.
export function nutrientsChanged(original: CreateFoodFields, current: CreateFoodFields): boolean {
  if (original.basis !== current.basis) return true
  return NUTRIENT_FIELDS.some(key => parseNumber(original[key]) !== parseNumber(current[key]))
}

const EMPTY_FOOD_FIELDS: CreateFoodFields = {
  name: '', basis: 'per100g', servingLabel: '', servingGrams: '', kcal: '', protein: '', carbs: '', fat: '',
}

export function prefillFromLookup(lookup: Exclude<BarcodeLookup, { kind: 'own' }>): FoodPrefill {
  if (lookup.kind === 'off') {
    return { fields: fieldsFromOffDraft(lookup.draft), barcode: lookup.barcode, fromOff: true, missing: lookup.draft.missing }
  }
  return { fields: { ...EMPTY_FOOD_FIELDS, name: lookup.name ?? '' }, barcode: lookup.barcode, fromOff: false, missing: [] }
}
