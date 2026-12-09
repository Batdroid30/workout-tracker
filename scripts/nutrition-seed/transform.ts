import { z } from 'zod'

export interface SeedServing {
  label: string
  grams: number
}

export interface SeedFood {
  source: 'indb' | 'usda'
  source_ref: string
  name: string
  aliases: string[]
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  fiber_g: number | null
  servings: SeedServing[]
}

const ServingSchema = z.object({
  label: z.string().trim().min(1),
  grams: z.number().positive(),
})

export const CuratedServingsSchema = z.record(
  z.string(),
  z.object({ aliases: z.array(z.string().trim().min(1)), servings: z.array(ServingSchema) })
)

/** Keyed by `source:source_ref`, e.g. `indb:ASC096`. */
export type CuratedServings = z.infer<typeof CuratedServingsSchema>

// Nothing edible is above ~900 kcal/100 g (pure fat), so a higher value is a parse error.
const MAX_KCAL_PER_100G = 900
const MIN_SERVING_GRAMS = 1
const MAX_SERVING_GRAMS = 1000
const MAX_USDA_SERVINGS = 3

const NutrientsSchema = z.object({
  kcal: z.number().min(0).max(MAX_KCAL_PER_100G),
  protein_g: z.number().min(0),
  carbs_g: z.number().min(0),
  fat_g: z.number().min(0),
  fiber_g: z.number().min(0).nullable(),
})

type Nutrients = z.infer<typeof NutrientsSchema>

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function parseNutrients(candidate: unknown): Nutrients | null {
  const result = NutrientsSchema.safeParse(candidate)
  if (!result.success) return null
  const { kcal, protein_g, carbs_g, fat_g, fiber_g } = result.data
  return {
    kcal: roundTo(kcal, 2),
    protein_g: roundTo(protein_g, 2),
    carbs_g: roundTo(carbs_g, 2),
    fat_g: roundTo(fat_g, 2),
    fiber_g: fiber_g === null ? null : roundTo(fiber_g, 2),
  }
}

/** Appends servings whose label (case-insensitive) is not already present. */
function mergeServings(base: SeedServing[], extra: SeedServing[]): SeedServing[] {
  const merged = [...base]
  const seenLabels = new Set(base.map((serving) => serving.label.toLowerCase()))
  for (const serving of extra) {
    const key = serving.label.toLowerCase()
    if (seenLabels.has(key)) continue
    seenLabels.add(key)
    merged.push(serving)
  }
  return merged
}

interface FoodParts {
  source: SeedFood['source']
  sourceRef: string
  name: string
  nutrients: Nutrients
  servings: SeedServing[]
}

function buildSeedFood(parts: FoodParts, curated: CuratedServings): SeedFood {
  const curation = curated[`${parts.source}:${parts.sourceRef}`]
  return {
    source: parts.source,
    source_ref: parts.sourceRef,
    name: parts.name,
    aliases: curation?.aliases ?? [],
    ...parts.nutrients,
    servings: mergeServings(parts.servings, curation?.servings ?? []),
  }
}

// ── INDB ─────────────────────────────────────────────────────────────────────

interface IndbServingParams {
  servingsUnit: string | null | undefined
  servingKcal: number | null | undefined
  kcalPer100g: number
}

/**
 * INDB gives nutrients per 100 g and per one household serving, but not the
 * serving's weight. The energy ratio recovers it: grams = serving kcal / kcal per 100 g × 100.
 */
export function deriveIndbServing({ servingsUnit, servingKcal, kcalPer100g }: IndbServingParams): SeedServing | null {
  const unit = servingsUnit?.trim()
  if (!unit || servingKcal == null || kcalPer100g <= 0) return null
  const grams = roundTo((servingKcal / kcalPer100g) * 100, 1)
  if (grams < MIN_SERVING_GRAMS || grams > MAX_SERVING_GRAMS) return null
  return { label: `1 ${unit}`, grams }
}

const IndbRowSchema = z.object({
  food_code: z.string().trim().min(1),
  food_name: z.string().trim().min(1),
  energy_kcal: z.number(),
  protein_g: z.number(),
  carb_g: z.number(),
  fat_g: z.number(),
  fibre_g: z.number().nullish(),
  servings_unit: z.string().nullish(),
  unit_serving_energy_kcal: z.number().nullish(),
})

export function transformIndbRow(row: unknown, curated: CuratedServings): SeedFood | null {
  const parsed = IndbRowSchema.safeParse(row)
  if (!parsed.success) return null
  const indb = parsed.data
  const nutrients = parseNutrients({
    kcal: indb.energy_kcal,
    protein_g: indb.protein_g,
    carbs_g: indb.carb_g,
    fat_g: indb.fat_g,
    fiber_g: indb.fibre_g ?? null,
  })
  if (!nutrients) return null
  const derived = deriveIndbServing({
    servingsUnit: indb.servings_unit,
    servingKcal: indb.unit_serving_energy_kcal,
    kcalPer100g: indb.energy_kcal,
  })
  return buildSeedFood(
    { source: 'indb', sourceRef: indb.food_code, name: indb.food_name, nutrients, servings: derived ? [derived] : [] },
    curated
  )
}

// ── USDA ─────────────────────────────────────────────────────────────────────

export const USDA_NUTRIENT_IDS = {
  energy: '1008',
  energyAtwaterSpecific: '2048',
  energyAtwaterGeneral: '2047',
  protein: '1003',
  carbs: '1005',
  fat: '1004',
  fiber: '1079',
} as const

// SR Legacy uses this measure unit when the unit lives in the modifier text instead.
const UNDETERMINED_UNIT = 'undetermined'

const UsdaPortionSchema = z.object({
  amount: z.string(),
  unitName: z.string(),
  modifier: z.string(),
  portionDescription: z.string(),
  gramWeight: z.string(),
})

const UsdaFoodSchema = z.object({
  fdcId: z.string().trim().min(1),
  description: z.string().trim().min(1),
  nutrients: z.record(z.string(), z.number().nullish()),
  portions: z.array(UsdaPortionSchema),
})

export type UsdaPortion = z.infer<typeof UsdaPortionSchema>
export type UsdaFoodInput = z.infer<typeof UsdaFoodSchema>

function formatAmount(amount: string): string {
  const value = Number(amount)
  return amount.trim() === '' || Number.isNaN(value) ? '' : String(value)
}

export function formatUsdaPortionLabel(portion: Omit<UsdaPortion, 'gramWeight'>): string {
  const unit = portion.unitName === UNDETERMINED_UNIT ? '' : portion.unitName
  const parts = [formatAmount(portion.amount), unit, portion.modifier, portion.portionDescription]
  return parts.map((part) => part.trim()).filter(Boolean).join(' ')
}

function toUsdaServings(portions: UsdaPortion[]): SeedServing[] {
  const candidates = portions
    .map((portion) => ({ label: formatUsdaPortionLabel(portion), grams: roundTo(Number(portion.gramWeight), 1) }))
    .filter((serving) => serving.label !== '' && serving.grams > 0)
  return mergeServings([], candidates).slice(0, MAX_USDA_SERVINGS)
}

// Nutrient 1005 is computed as 100 − water − protein − fat − ash, so foods with
// no carbohydrate (meat, fish) can land a few tenths below zero. That is noise;
// anything at or below −1 g is still treated as bad data.
const CARB_BY_DIFFERENCE_NOISE_FLOOR = -1

function readCarbsByDifference(value: number | null | undefined): number | null | undefined {
  if (value == null || value >= 0 || value <= CARB_BY_DIFFERENCE_NOISE_FLOOR) return value
  return 0
}

function pickUsdaEnergy(nutrients: UsdaFoodInput['nutrients']): number | undefined {
  const { energy, energyAtwaterSpecific, energyAtwaterGeneral } = USDA_NUTRIENT_IDS
  return nutrients[energy] ?? nutrients[energyAtwaterSpecific] ?? nutrients[energyAtwaterGeneral] ?? undefined
}

export function transformUsdaFood(food: unknown, curated: CuratedServings): SeedFood | null {
  const parsed = UsdaFoodSchema.safeParse(food)
  if (!parsed.success) return null
  const { fdcId, description, nutrients: byId, portions } = parsed.data
  const nutrients = parseNutrients({
    kcal: pickUsdaEnergy(byId),
    protein_g: byId[USDA_NUTRIENT_IDS.protein],
    carbs_g: readCarbsByDifference(byId[USDA_NUTRIENT_IDS.carbs]),
    fat_g: byId[USDA_NUTRIENT_IDS.fat],
    fiber_g: byId[USDA_NUTRIENT_IDS.fiber] ?? null,
  })
  if (!nutrients) return null
  return buildSeedFood(
    { source: 'usda', sourceRef: fdcId, name: description, nutrients, servings: toUsdaServings(portions) },
    curated
  )
}
