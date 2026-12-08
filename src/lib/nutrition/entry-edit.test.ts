import { describe, expect, it } from 'vitest'
import {
  PER_100G_OPTION,
  entryUpdateInput,
  initialEntryEdit,
  previewEntryMacros,
  servingOptionsFor,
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

describe('servingOptionsFor', () => {
  it('lists the food servings then 100 g', () => {
    expect(servingOptionsFor(ROTI, ENTRY).map(option => option.text)).toEqual(['1 roti', '100 g'])
  })

  it('keeps a serving the food no longer lists', () => {
    const entry = { ...ENTRY, serving_label: '1 big roti', grams: 120 }
    expect(servingOptionsFor(ROTI, entry)[1]).toEqual({ label: '1 big roti', text: '1 big roti', grams: 60 })
  })
})

describe('initialEntryEdit', () => {
  it('starts on the entry serving and quantity', () => {
    const options = servingOptionsFor(ROTI, ENTRY)
    expect(initialEntryEdit(ENTRY, options)).toEqual({ option: options[0], quantity: 2 })
  })

  it('opens a weighed entry in 100 g units', () => {
    const weighed = { ...ENTRY, serving_label: null, quantity: 1, grams: 150 }
    expect(initialEntryEdit(weighed, servingOptionsFor(ROTI, weighed))).toEqual({ option: PER_100G_OPTION, quantity: 1.5 })
  })

  it('keeps the stored quantity when there is no food to pick servings from', () => {
    expect(initialEntryEdit({ ...ENTRY, quantity: 3 }, []).quantity).toBe(3)
  })
})

describe('previewEntryMacros', () => {
  it('recomputes from the food', () => {
    expect(previewEntryMacros(ENTRY, ROTI, { option: PER_100G_OPTION, quantity: 0.4 }).kcal).toBe(48)
  })

  it('scales the snapshot when there is no food', () => {
    const quickAdd = { ...ENTRY, food_id: null, serving_label: null, grams: null, quantity: 1, kcal: 300, protein_g: 10 }
    const preview = previewEntryMacros(quickAdd, null, { option: PER_100G_OPTION, quantity: 1.5 })
    expect(preview.kcal).toBe(450)
    expect(preview.protein_g).toBe(15)
  })
})

describe('entryUpdateInput', () => {
  it('sends the chosen serving and its grams', () => {
    const [roti] = servingOptionsFor(ROTI, ENTRY)
    expect(entryUpdateInput(ENTRY, ROTI, { option: roti, quantity: 3 })).toEqual({
      id: 'entry-1', serving_label: '1 roti', quantity: 3, grams: 120,
    })
  })

  it('keeps a quick add unlabelled with a positive placeholder for grams', () => {
    const quickAdd = { ...ENTRY, food_id: null, serving_label: null, grams: null, quantity: 1 }
    expect(entryUpdateInput(quickAdd, null, { option: PER_100G_OPTION, quantity: 2 })).toEqual({
      id: 'entry-1', serving_label: null, quantity: 2, grams: 2,
    })
  })
})
