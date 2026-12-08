import { describe, expect, it } from 'vitest'
import {
  GRAMS_OPTION,
  editGrams,
  entryAmount,
  entryUpdateInput,
  initialEntryEdit,
  initialFoodEdit,
  previewEntryMacros,
  servingOptionsFor,
  servingOptionsForFood,
  stepperLimits,
  switchServing,
} from './entry-edit'
import type { Food, FoodLogEntry } from '@/types/nutrition'

const ROTI: Food = {
  id: 'food-1',
  name: 'Roti',
  aliases: [],
  source: 'indb',
  is_verified: true,
  created_by: null,
  kcal: 120,
  protein_g: 3.1,
  carbs_g: 18.2,
  fat_g: 3.7,
  fiber_g: null,
  servings: [{ id: 'serving-1', label: '1 roti', grams: 40 }],
}

const ENTRY: FoodLogEntry = {
  id: 'entry-1',
  logged_on: '2026-12-08',
  meal: 'dinner',
  food_id: 'food-1',
  name: 'Roti',
  serving_label: '1 roti',
  quantity: 2,
  grams: 80,
  kcal: 96,
  protein_g: 2.5,
  carbs_g: 14.6,
  fat_g: 3,
}

const WEIGHED = { ...ENTRY, serving_label: null, quantity: 1.5, grams: 150 }
const QUICK_ADD = { ...ENTRY, food_id: null, serving_label: null, grams: null, quantity: 1, kcal: 300, protein_g: 10 }

describe('servingOptionsFor', () => {
  it('lists the food servings then grams', () => {
    expect(servingOptionsFor(ROTI, ENTRY).map(option => option.text)).toEqual(['1 roti', 'Grams'])
  })

  it('keeps a serving the food no longer lists', () => {
    const entry = { ...ENTRY, serving_label: '1 big roti', grams: 120 }
    expect(servingOptionsFor(ROTI, entry)[1]).toMatchObject({ kind: 'serving', label: '1 big roti', grams: 60 })
  })

  it('gives a catalogue "100 g" serving a key distinct from grams and drops duplicate labels', () => {
    const food = { ...ROTI, servings: [
      { id: 's1', label: '100 g', grams: 100 },
      { id: 's2', label: '100 g', grams: 100 },
    ] }
    const keys = servingOptionsFor(food, WEIGHED).map(option => option.key)
    expect(keys).toEqual(['serving:100 g', 'grams'])
  })
})

describe('stepperLimits', () => {
  it('steps grams by 10 from 1 to 5,000 and servings by 0.5 from 0.5 to 50', () => {
    expect(stepperLimits(GRAMS_OPTION)).toEqual({ step: 10, min: 1, max: 5000 })
    expect(stepperLimits(servingOptionsFor(ROTI, ENTRY)[0])).toEqual({ step: 0.5, min: 0.5, max: 50 })
  })
})

describe('initialEntryEdit', () => {
  it('starts on the entry serving and quantity', () => {
    const options = servingOptionsFor(ROTI, ENTRY)
    expect(initialEntryEdit(ENTRY, options)).toEqual({ option: options[0], amount: 2 })
  })

  it('opens a weighed entry in grams', () => {
    expect(initialEntryEdit(WEIGHED, servingOptionsFor(ROTI, WEIGHED))).toEqual({ option: GRAMS_OPTION, amount: 150 })
  })

  it('keeps the stored quantity when there is no food to pick servings from', () => {
    const edit = initialEntryEdit({ ...QUICK_ADD, quantity: 3 }, [])
    expect(edit.amount).toBe(3)
    expect(edit.option.kind).toBe('serving')
  })
})

describe('switchServing', () => {
  it('carries the weight across to grams', () => {
    const options = servingOptionsFor(ROTI, ENTRY)
    expect(switchServing({ option: options[0], amount: 2 }, GRAMS_OPTION)).toEqual({ option: GRAMS_OPTION, amount: 80 })
  })

  it('snaps to the 0.5 serving grid', () => {
    const [roti] = servingOptionsFor(ROTI, ENTRY)
    expect(switchServing({ option: GRAMS_OPTION, amount: 95 }, roti).amount).toBe(2.5)
    expect(switchServing({ option: GRAMS_OPTION, amount: 5 }, roti).amount).toBe(0.5)
  })

  it('resets the count to 1 when moving to a different serving', () => {
    const dal: Food = {
      ...ROTI,
      name: 'Mixed dal',
      servings: [{ id: 'bowl', label: '1 bowl', grams: 298 }, { id: 'katori', label: '1 katori', grams: 150 }],
    }
    const [bowl, katori] = servingOptionsForFood(dal)
    expect(switchServing({ option: bowl, amount: 1 }, katori)).toEqual({ option: katori, amount: 1 })
    expect(switchServing({ option: katori, amount: 3 }, bowl)).toEqual({ option: bowl, amount: 1 })
  })

  it('clamps the reset count when one serving is over the weight cap', () => {
    const huge: Food = {
      ...ROTI,
      servings: [{ id: 'small', label: '1 cup', grams: 200 }, { id: 'vat', label: '1 vat', grams: 8000 }],
    }
    const [cup, vat] = servingOptionsForFood(huge)
    expect(switchServing({ option: cup, amount: 2 }, vat).amount).toBe(0.5)
  })

  it('leaves the amount alone when the same serving is tapped again', () => {
    const [roti] = servingOptionsForFood(ROTI)
    expect(switchServing({ option: roti, amount: 2.5 }, roti)).toEqual({ option: roti, amount: 2.5 })
  })
})

describe('previewEntryMacros', () => {
  it('recomputes from the food in grams', () => {
    expect(previewEntryMacros(ENTRY, ROTI, { option: GRAMS_OPTION, amount: 40 }).kcal).toBe(48)
  })

  it('scales the snapshot when there is no food', () => {
    const preview = previewEntryMacros(QUICK_ADD, null, { ...initialEntryEdit(QUICK_ADD, []), amount: 1.5 })
    expect(preview.kcal).toBe(450)
    expect(preview.protein_g).toBe(15)
  })
})

describe('editGrams', () => {
  it('multiplies servings out to grams', () => {
    expect(editGrams({ option: servingOptionsFor(ROTI, ENTRY)[0], amount: 1.5 })).toBe(60)
  })
})

describe('entryUpdateInput', () => {
  it('sends the chosen serving and its grams', () => {
    const [roti] = servingOptionsFor(ROTI, ENTRY)
    expect(entryUpdateInput(ENTRY, ROTI, { option: roti, amount: 3 })).toEqual({
      id: 'entry-1', serving_label: '1 roti', quantity: 3, grams: 120,
    })
  })

  it('stores grams mode as quantity = grams / 100', () => {
    expect(entryUpdateInput(WEIGHED, ROTI, { option: GRAMS_OPTION, amount: 37 })).toEqual({
      id: 'entry-1', serving_label: null, quantity: 0.37, grams: 37,
    })
  })

  it('keeps a quick add unlabelled with a positive placeholder for grams', () => {
    expect(entryUpdateInput(QUICK_ADD, null, { ...initialEntryEdit(QUICK_ADD, []), amount: 2 })).toEqual({
      id: 'entry-1', serving_label: null, quantity: 2, grams: 2,
    })
  })
})

describe('stepperLimits for heavy servings', () => {
  it('caps the count so the entry stays within 5,000 g', () => {
    const [bowl] = servingOptionsForFood({ ...ROTI, servings: [{ id: 's1', label: '1 pot', grams: 300 }] })
    expect(stepperLimits(bowl).max).toBe(16.5)
  })

  it('never caps below one step', () => {
    const [huge] = servingOptionsForFood({ ...ROTI, servings: [{ id: 's1', label: '1 sack', grams: 5000 }] })
    expect(stepperLimits(huge)).toEqual({ step: 0.5, min: 0.5, max: 1 })
  })
})

describe('servingOptionsForFood', () => {
  it('lists the food servings then grams', () => {
    expect(servingOptionsForFood(ROTI).map(option => option.text)).toEqual(['1 roti', 'Grams'])
  })

  it('offers only grams when the food has no servings', () => {
    expect(servingOptionsForFood({ ...ROTI, servings: [] })).toEqual([GRAMS_OPTION])
  })
})

describe('initialFoodEdit', () => {
  const options = servingOptionsForFood(ROTI)

  it('defaults to one of the first serving', () => {
    expect(initialFoodEdit(options)).toEqual({ option: options[0], amount: 1 })
  })

  it('defaults to 100 g when the food has no servings', () => {
    expect(initialFoodEdit([GRAMS_OPTION])).toEqual({ option: GRAMS_OPTION, amount: 100 })
  })

  it('starts on a given serving and quantity', () => {
    expect(initialFoodEdit(options, { serving: '1 roti', quantity: 3 })).toEqual({ option: options[0], amount: 3 })
  })

  it('reads a weighed quantity back as grams', () => {
    expect(initialFoodEdit(options, { serving: null, quantity: 1.5 })).toEqual({ option: GRAMS_OPTION, amount: 150 })
  })

  it('falls back to the default when the serving is no longer listed', () => {
    expect(initialFoodEdit(options, { serving: '1 big roti', quantity: 2 })).toEqual({ option: options[0], amount: 1 })
  })

  it('clamps a quantity outside the stepper limits', () => {
    expect(initialFoodEdit(options, { serving: '1 roti', quantity: 80 }).amount).toBe(50)
  })
})

describe('entryAmount', () => {
  it('stores grams mode as quantity = grams / 100', () => {
    expect(entryAmount({ option: GRAMS_OPTION, amount: 37 })).toEqual({ serving_label: null, quantity: 0.37, grams: 37 })
  })

  it('stores a serving with its count and total grams', () => {
    const [roti] = servingOptionsForFood(ROTI)
    expect(entryAmount({ option: roti, amount: 2 })).toEqual({ serving_label: '1 roti', quantity: 2, grams: 80 })
  })
})
