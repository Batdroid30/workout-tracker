import { describe, expect, it } from 'vitest'
import { entryServingText, foodBadge, foodServingHint } from './labels'
import type { Food } from '@/types/nutrition'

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

describe('entryServingText', () => {
  it('shows quantity and serving for a named serving', () => {
    expect(entryServingText({ serving_label: '1 roti', quantity: 2, grams: 80 })).toBe('2 × 1 roti')
  })

  it('shows grams when the entry was weighed', () => {
    expect(entryServingText({ serving_label: null, quantity: 1.5, grams: 150 })).toBe('150 g')
  })

  it('shows nothing for a quick add', () => {
    expect(entryServingText({ serving_label: null, quantity: 1, grams: null })).toBeNull()
  })
})

describe('foodBadge', () => {
  it('marks verified catalogue foods', () => {
    expect(foodBadge(ROTI)).toBe('Verified')
  })

  it('marks the lifter’s own foods', () => {
    expect(foodBadge({ ...ROTI, source: 'user', is_verified: false })).toBe('My food')
  })

  it('marks Open Food Facts foods', () => {
    expect(foodBadge({ ...ROTI, source: 'off', is_verified: false })).toBe('Open Food Facts')
  })

  it('shows no badge for an unverified catalogue food', () => {
    expect(foodBadge({ ...ROTI, is_verified: false })).toBeNull()
  })
})

describe('foodServingHint', () => {
  it('uses the first serving', () => {
    expect(foodServingHint(ROTI)).toEqual({ label: '1 roti', kcal: 48 })
  })

  it('falls back to 100 g when the food has no servings', () => {
    expect(foodServingHint({ ...ROTI, servings: [] })).toEqual({ label: '100 g', kcal: 120 })
  })
})
