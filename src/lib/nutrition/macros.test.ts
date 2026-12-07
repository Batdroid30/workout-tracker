import { describe, expect, it } from 'vitest'
import { gramsFor, macrosForGrams, sumMacros, totalsByMeal } from './macros'
import type { FoodLogEntry } from '@/types/nutrition'

describe('macrosForGrams', () => {
  it('scales per-100g macros, rounding macros to 1 decimal and kcal to whole', () => {
    const per100g = { kcal: 120, protein_g: 3.1, carbs_g: 18.2, fat_g: 3.7 }
    expect(macrosForGrams(per100g, 40)).toEqual({ kcal: 48, protein_g: 1.2, carbs_g: 7.3, fat_g: 1.5 })
  })
})

describe('gramsFor', () => {
  it('multiplies quantity by serving grams', () => {
    expect(gramsFor(1.5, 40)).toBe(60)
  })
})

describe('sumMacros', () => {
  it('returns zeros for no entries', () => {
    expect(sumMacros([])).toEqual({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 })
  })

  it('adds every field', () => {
    const total = sumMacros([
      { kcal: 100, protein_g: 1.1, carbs_g: 2.2, fat_g: 3.3 },
      { kcal: 50, protein_g: 0.2, carbs_g: 0.1, fat_g: 0.1 },
    ])
    expect(total).toEqual({ kcal: 150, protein_g: 1.3, carbs_g: 2.3, fat_g: 3.4 })
  })
})

describe('totalsByMeal', () => {
  it('has every meal, zero when empty', () => {
    const lunch: FoodLogEntry = {
      id: 'e1', logged_on: '2026-12-05', meal: 'lunch', food_id: null, name: 'Rice',
      serving_label: null, quantity: 1, grams: null,
      kcal: 300, protein_g: 6, carbs_g: 60, fat_g: 2,
    }
    const zero = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
    expect(totalsByMeal([lunch])).toEqual({
      breakfast: zero,
      lunch: { kcal: 300, protein_g: 6, carbs_g: 60, fat_g: 2 },
      snacks: zero,
      dinner: zero,
    })
  })
})
