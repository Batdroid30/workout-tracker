import { describe, expect, it } from 'vitest'
import {
  createFoodInput,
  fieldsFromOffDraft,
  hasPartialServing,
  nutrientsChanged,
  prefillFromLookup,
  quickAddInput,
  targetOverridesInput,
  type CreateFoodFields,
  type QuickAddFields,
} from './food-forms'

const TARGET = { date: '2026-12-08', meal: 'snacks' as const }
const QUICK_ADD: QuickAddFields = { label: '', kcal: '500', protein: '', carbs: '', fat: '' }

describe('quickAddInput', () => {
  it('needs only calories, defaulting the label and macros', () => {
    expect(quickAddInput(QUICK_ADD, TARGET)).toEqual({
      logged_on: '2026-12-08', meal: 'snacks', name: 'Quick add', kcal: 500, protein_g: 0, carbs_g: 0, fat_g: 0,
    })
  })

  it('keeps a label and macros that were filled in', () => {
    const input = quickAddInput({ label: ' Wedding buffet ', kcal: '900', protein: '30.5', carbs: '', fat: '40' }, TARGET)
    expect(input).toMatchObject({ name: 'Wedding buffet', protein_g: 30.5, fat_g: 40 })
  })

  it('is null without calories', () => {
    expect(quickAddInput({ ...QUICK_ADD, kcal: '' }, TARGET)).toBeNull()
  })

  it('is null when a value is out of range', () => {
    expect(quickAddInput({ ...QUICK_ADD, kcal: '20000' }, TARGET)).toBeNull()
    expect(quickAddInput({ ...QUICK_ADD, protein: '-5' }, TARGET)).toBeNull()
  })
})

const PER_100G: CreateFoodFields = {
  name: 'Poha',
  basis: 'per100g',
  servingLabel: '',
  servingGrams: '',
  kcal: '130',
  protein: '2.5',
  carbs: '',
  fat: '3',
}

describe('createFoodInput', () => {
  it('builds a per-100 g food with blank macros as zero and no serving', () => {
    expect(createFoodInput(PER_100G)).toEqual({
      name: 'Poha', basis: 'per100g', kcal: 130, protein_g: 2.5, carbs_g: 0, fat_g: 3, source: 'user',
    })
  })

  it('keeps an optional serving when both its fields are filled in', () => {
    const input = createFoodInput({ ...PER_100G, servingLabel: '1 plate', servingGrams: '150' })
    expect(input).toMatchObject({ serving_label: '1 plate', serving_grams: 150 })
  })

  it('needs a serving for per-serving macros', () => {
    expect(createFoodInput({ ...PER_100G, basis: 'perServing' })).toBeNull()
    expect(createFoodInput({ ...PER_100G, basis: 'perServing', servingLabel: '1 bar', servingGrams: '40' }))
      .toMatchObject({ basis: 'perServing', serving_label: '1 bar', serving_grams: 40 })
  })

  it('is null without a name or calories', () => {
    expect(createFoodInput({ ...PER_100G, name: '  ' })).toBeNull()
    expect(createFoodInput({ ...PER_100G, kcal: '' })).toBeNull()
  })
})

describe('hasPartialServing', () => {
  it('is true when only one of the serving fields is filled in', () => {
    expect(hasPartialServing({ ...PER_100G, servingLabel: '1 plate' })).toBe(true)
    expect(hasPartialServing({ ...PER_100G, servingGrams: '150' })).toBe(true)
  })

  it('is false when both or neither are filled in', () => {
    expect(hasPartialServing(PER_100G)).toBe(false)
    expect(hasPartialServing({ ...PER_100G, servingLabel: '1 plate', servingGrams: '150' })).toBe(false)
  })
})

describe('createFoodInput with half a serving', () => {
  it('is null for a per-100 g food with only a serving name or only its grams', () => {
    expect(createFoodInput({ ...PER_100G, servingLabel: '1 plate' })).toBeNull()
    expect(createFoodInput({ ...PER_100G, servingGrams: '150' })).toBeNull()
  })
})

describe('targetOverridesInput', () => {
  it('saves typed values as whole numbers', () => {
    expect(targetOverridesInput({ calories: ' 2500 ', protein: '160' })).toEqual({
      success: true,
      data: { calorie_target_override: 2500, protein_target_override: 160 },
    })
  })

  it('saves a blank field as null, so it returns to the calculated target', () => {
    expect(targetOverridesInput({ calories: '', protein: '' })).toEqual({
      success: true,
      data: { calorie_target_override: null, protein_target_override: null },
    })
  })

  it('explains the calorie limits', () => {
    for (const calories of ['799', '6001', '2500.5', 'abc']) {
      expect(targetOverridesInput({ calories, protein: '' }), calories).toEqual({
        success: false,
        error: 'Calories must be a whole number from 800 to 6,000.',
      })
    }
  })

  it('explains the protein limits', () => {
    expect(targetOverridesInput({ calories: '', protein: '401' })).toEqual({
      success: false,
      error: 'Protein must be a whole number from 20 to 400 g.',
    })
  })
})

const OFF_DRAFT = {
  name: 'MuscleBlaze Whey',
  kcal: 391.6,
  protein_g: 70,
  carbs_g: 9.5,
  fat_g: 5.2,
  serving: { label: '1 scoop (30 g)', grams: 30 },
  missing: [],
}

describe('fieldsFromOffDraft', () => {
  it('rounds values to one decimal, as a label prints them', () => {
    const fields = fieldsFromOffDraft({ ...OFF_DRAFT, kcal: 391.6666667, protein_g: 23.333333, serving: { label: '1 scoop', grams: 33.33333 } })
    expect(fields).toMatchObject({ kcal: '391.7', protein: '23.3', servingGrams: '33.3' })
  })

  it('round-trips to the draft values per 100 g', () => {
    expect(createFoodInput(fieldsFromOffDraft(OFF_DRAFT))).toEqual({
      name: 'MuscleBlaze Whey',
      basis: 'per100g',
      serving_label: '1 scoop (30 g)',
      serving_grams: 30,
      kcal: 391.6,
      protein_g: 70,
      carbs_g: 9.5,
      fat_g: 5.2,
      source: 'user',
    })
  })

  it('leaves the serving blank when the draft has none', () => {
    expect(fieldsFromOffDraft({ ...OFF_DRAFT, serving: null })).toMatchObject({ servingLabel: '', servingGrams: '' })
  })
})

describe('nutrientsChanged', () => {
  const original = fieldsFromOffDraft(OFF_DRAFT)

  it('ignores name and serving label edits', () => {
    expect(nutrientsChanged(original, { ...original, name: 'My whey', servingLabel: '1 scoop' })).toBe(false)
  })

  it('treats the same number written differently as unchanged', () => {
    expect(nutrientsChanged(original, { ...original, protein: '70.0' })).toBe(false)
  })

  it('notices a changed nutrient or serving weight', () => {
    expect(nutrientsChanged(original, { ...original, protein: '72' })).toBe(true)
    expect(nutrientsChanged(original, { ...original, servingGrams: '33' })).toBe(true)
  })
})

describe('prefillFromLookup', () => {
  it('fills every value from Open Food Facts', () => {
    expect(prefillFromLookup({ kind: 'off', barcode: '8906116953181', draft: OFF_DRAFT })).toEqual({
      fields: fieldsFromOffDraft(OFF_DRAFT),
      barcode: '8906116953181',
      fromOff: true,
      missing: [],
    })
  })

  it('fills only the name when the product was not found', () => {
    const prefill = prefillFromLookup({ kind: 'notFound', barcode: '0000000000000', name: 'Mystery bar' })
    expect(prefill).toMatchObject({ barcode: '0000000000000', fromOff: false, fields: { name: 'Mystery bar', kcal: '' } })
  })
})
