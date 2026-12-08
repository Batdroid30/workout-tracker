import { describe, expect, it } from 'vitest'
import { savableMealItems, savedMealMacros } from './meal-items'
import type { Food, FoodLogEntry, SavedMeal } from '@/types/nutrition'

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

describe('savedMealMacros', () => {
  it('sums each item at its grams', () => {
    const roti: Food = {
      id: 'food-1', name: 'Roti', aliases: [], source: 'indb', is_verified: true, created_by: null,
      kcal: 120, protein_g: 3, carbs_g: 18, fat_g: 4, fiber_g: null, servings: [],
    }
    const meal: SavedMeal = {
      id: 'meal-1',
      name: 'Usual breakfast',
      items: [
        { id: 'item-1', food: roti, serving_label: '1 roti', quantity: 2, grams: 80, position: 0 },
        { id: 'item-2', food: roti, serving_label: null, quantity: 0.5, grams: 50, position: 1 },
      ],
    }
    expect(savedMealMacros(meal)).toEqual({ kcal: 156, protein_g: 3.9, carbs_g: 23.4, fat_g: 5.2 })
  })
})
