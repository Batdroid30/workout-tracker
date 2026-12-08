import { describe, expect, it } from 'vitest'
import { savableMealItems } from './meal-items'
import type { FoodLogEntry } from '@/types/nutrition'

const BASE: FoodLogEntry = {
  id: 'entry-1',
  logged_on: '2026-12-08',
  meal: 'dinner',
  food_id: 'food-1',
  name: 'Roti',
  serving_label: '1 roti',
  quantity: 2,
  grams: 80,
  kcal: 240,
  protein_g: 6,
  carbs_g: 40,
  fat_g: 4,
}

describe('savableMealItems', () => {
  it('keeps food entries with grams and drops quick adds', () => {
    const quickAdd = { ...BASE, id: 'entry-2', food_id: null, serving_label: null, grams: null }
    expect(savableMealItems([BASE, quickAdd])).toEqual([
      { food_id: 'food-1', serving_label: '1 roti', quantity: 2, grams: 80 },
    ])
  })
})
