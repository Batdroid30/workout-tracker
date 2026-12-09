import { describe, expect, it } from 'vitest'
import {
  deriveIndbServing,
  formatUsdaPortionLabel,
  transformIndbRow,
  transformUsdaFood,
  type CuratedServings,
} from './transform'

// Shaped like a row of INDB.xlsx "Nutrient Data", keyed by header name.
const chapatiRow = {
  food_code: 'ASC096',
  food_name: 'Chapati/Roti',
  energy_kcal: 202.6123,
  carb_g: 30.3,
  protein_g: 6.21,
  fat_g: 6.2,
  fibre_g: 4.8,
  servings_unit: 'chapati',
  unit_serving_energy_kcal: 81.04,
}

const noCuration: CuratedServings = {}

describe('deriveIndbServing', () => {
  it('derives grams from per-serving kcal over per-100 g kcal', () => {
    expect(deriveIndbServing({ servingsUnit: 'bowl', servingKcal: 150, kcalPer100g: 100 }))
      .toEqual({ label: '1 bowl', grams: 150 })
  })

  it('rounds grams to one decimal', () => {
    expect(deriveIndbServing({ servingsUnit: 'chapati', servingKcal: 81.04, kcalPer100g: 202.6123 }))
      .toEqual({ label: '1 chapati', grams: 40 })
  })

  it('returns null when kcal per 100 g is zero', () => {
    expect(deriveIndbServing({ servingsUnit: 'cup', servingKcal: 0, kcalPer100g: 0 })).toBeNull()
  })

  it('returns null when the unit is blank or missing', () => {
    expect(deriveIndbServing({ servingsUnit: '  ', servingKcal: 50, kcalPer100g: 100 })).toBeNull()
    expect(deriveIndbServing({ servingsUnit: null, servingKcal: 50, kcalPer100g: 100 })).toBeNull()
  })

  it('returns null when the serving kcal is missing', () => {
    expect(deriveIndbServing({ servingsUnit: 'cup', servingKcal: null, kcalPer100g: 100 })).toBeNull()
  })

  it('returns null when grams fall outside 1–1000', () => {
    expect(deriveIndbServing({ servingsUnit: 'pinch', servingKcal: 0.5, kcalPer100g: 100 })).toBeNull()
    expect(deriveIndbServing({ servingsUnit: 'pot', servingKcal: 1500, kcalPer100g: 100 })).toBeNull()
  })
})

describe('transformIndbRow', () => {
  it('maps a complete row to a SeedFood with per-100 g values', () => {
    expect(transformIndbRow(chapatiRow, noCuration)).toEqual({
      source: 'indb',
      source_ref: 'ASC096',
      name: 'Chapati/Roti',
      aliases: [],
      kcal: 202.61,
      protein_g: 6.21,
      carbs_g: 30.3,
      fat_g: 6.2,
      fiber_g: 4.8,
      servings: [{ label: '1 chapati', grams: 40 }],
    })
  })

  it('trims the food name and code', () => {
    const food = transformIndbRow({ ...chapatiRow, food_code: ' ASC096 ', food_name: 'Roti ' }, noCuration)
    expect(food?.source_ref).toBe('ASC096')
    expect(food?.name).toBe('Roti')
  })

  it('returns null when energy is missing', () => {
    const { energy_kcal: _omitted, ...rowWithoutEnergy } = chapatiRow
    expect(transformIndbRow(rowWithoutEnergy, noCuration)).toBeNull()
  })

  it('returns null for a negative macro', () => {
    expect(transformIndbRow({ ...chapatiRow, protein_g: -1 }, noCuration)).toBeNull()
  })

  it('returns null for a non-numeric macro', () => {
    expect(transformIndbRow({ ...chapatiRow, fat_g: 'n/a' }, noCuration)).toBeNull()
  })

  it('returns null when kcal exceeds 900 per 100 g', () => {
    expect(transformIndbRow({ ...chapatiRow, energy_kcal: 901 }, noCuration)).toBeNull()
  })

  it('keeps fibre null when it is missing', () => {
    expect(transformIndbRow({ ...chapatiRow, fibre_g: null }, noCuration)?.fiber_g).toBeNull()
  })

  it('keeps the food but drops the serving when the unit is blank', () => {
    expect(transformIndbRow({ ...chapatiRow, servings_unit: '' }, noCuration)?.servings).toEqual([])
  })

  it('merges curated aliases and servings without duplicating labels', () => {
    const curated: CuratedServings = {
      'indb:ASC096': {
        aliases: ['roti', 'phulka'],
        servings: [
          { label: '1 Chapati', grams: 35 },
          { label: '1 roti', grams: 40 },
        ],
      },
    }
    const food = transformIndbRow(chapatiRow, curated)
    expect(food?.aliases).toEqual(['roti', 'phulka'])
    expect(food?.servings).toEqual([
      { label: '1 chapati', grams: 40 },
      { label: '1 roti', grams: 40 },
    ])
  })
})

describe('formatUsdaPortionLabel', () => {
  it('joins amount, unit and modifier', () => {
    expect(formatUsdaPortionLabel({ amount: '1.0', unitName: 'cup', modifier: 'chopped', portionDescription: '' }))
      .toBe('1 cup chopped')
  })

  it('leaves out the undetermined unit used by SR Legacy', () => {
    expect(formatUsdaPortionLabel({ amount: '1', unitName: 'undetermined', modifier: 'slice, medium', portionDescription: '' }))
      .toBe('1 slice, medium')
  })

  it('falls back to the portion description', () => {
    expect(formatUsdaPortionLabel({ amount: '', unitName: 'undetermined', modifier: '', portionDescription: '1 large egg' }))
      .toBe('1 large egg')
  })
})

const milk = {
  fdcId: '322892',
  description: 'Milk, whole, 3.25% milkfat, with added vitamin D',
  nutrients: { '1008': 61.2, '1003': 3.27, '1005': 4.63, '1004': 3.2, '1079': 0 },
  portions: [
    { amount: '1.0', unitName: 'cup', modifier: '', portionDescription: '', gramWeight: '229.0' },
    { amount: '1.0', unitName: 'tablespoon', modifier: '', portionDescription: '', gramWeight: '15.0' },
  ],
}

describe('transformUsdaFood', () => {
  it('maps nutrient ids 1008, 1003, 1005, 1004 and 1079', () => {
    expect(transformUsdaFood(milk, noCuration)).toEqual({
      source: 'usda',
      source_ref: '322892',
      name: 'Milk, whole, 3.25% milkfat, with added vitamin D',
      aliases: [],
      kcal: 61.2,
      protein_g: 3.27,
      carbs_g: 4.63,
      fat_g: 3.2,
      fiber_g: 0,
      servings: [
        { label: '1 cup', grams: 229 },
        { label: '1 tablespoon', grams: 15 },
      ],
    })
  })

  it('falls back to Atwater specific, then general, energy when 1008 is absent', () => {
    const specific = { ...milk, nutrients: { ...milk.nutrients, '1008': undefined, '2048': 62, '2047': 60 } }
    const general = { ...milk, nutrients: { '1003': 3.27, '1005': 4.63, '1004': 3.2, '2047': 60 } }
    expect(transformUsdaFood(specific, noCuration)?.kcal).toBe(62)
    expect(transformUsdaFood(general, noCuration)?.kcal).toBe(60)
  })

  it('returns null when no energy nutrient is present', () => {
    expect(transformUsdaFood({ ...milk, nutrients: { '1003': 3 } }, noCuration)).toBeNull()
  })

  it('treats a missing carbohydrate as invalid', () => {
    expect(transformUsdaFood({ ...milk, nutrients: { '1008': 61, '1003': 3, '1004': 3 } }, noCuration)).toBeNull()
  })

  it('reads a slightly negative carbohydrate-by-difference as zero', () => {
    const chicken = { ...milk, nutrients: { '2048': 132.8, '1003': 21.4, '1004': 4.78, '1005': -0.43 } }
    expect(transformUsdaFood(chicken, noCuration)?.carbs_g).toBe(0)
  })

  it('still rejects a carbohydrate of -1 g or lower', () => {
    expect(transformUsdaFood({ ...milk, nutrients: { ...milk.nutrients, '1005': -1 } }, noCuration)).toBeNull()
  })

  it('keeps fiber null when 1079 is absent', () => {
    const nutrients = { '1008': 61.2, '1003': 3.27, '1005': 4.63, '1004': 3.2 }
    expect(transformUsdaFood({ ...milk, nutrients }, noCuration)?.fiber_g).toBeNull()
  })

  it('keeps at most three portions with a positive gram weight', () => {
    const portion = { amount: '1', unitName: 'undetermined', portionDescription: '' }
    const portions = [
      { ...portion, modifier: 'zero', gramWeight: '0' },
      { ...portion, modifier: 'a', gramWeight: '10' },
      { ...portion, modifier: 'b', gramWeight: '20' },
      { ...portion, modifier: 'c', gramWeight: '30' },
      { ...portion, modifier: 'd', gramWeight: '40' },
    ]
    expect(transformUsdaFood({ ...milk, portions }, noCuration)?.servings.map((s) => s.label))
      .toEqual(['1 a', '1 b', '1 c'])
  })

  it('returns null for malformed input', () => {
    expect(transformUsdaFood({ fdcId: 1 }, noCuration)).toBeNull()
  })
})
