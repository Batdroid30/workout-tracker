import { describe, expect, it } from 'vitest'
import {
  ADD_FOOD_CREDIT,
  DATA_CREDIT,
  entryServingText,
  foodBadge,
  foodServingHint,
  formatKcal,
  formatProtein,
  kcalAgainstTarget,
  proteinAgainstTarget,
} from './labels'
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
  it('counts a "1 …" serving in its unit', () => {
    expect(entryServingText({ serving_label: '1 roti', quantity: 2, grams: 80 })).toBe('2 roti')
    expect(entryServingText({ serving_label: '1 katori', quantity: 1.5, grams: 225 })).toBe('1.5 katori')
    expect(entryServingText({ serving_label: '1 roti', quantity: 1, grams: 40 })).toBe('1 roti')
  })

  it('keeps quantity × label for other servings', () => {
    expect(entryServingText({ serving_label: 'Small bowl', quantity: 2, grams: 300 })).toBe('2 × Small bowl')
    expect(entryServingText({ serving_label: '10 almonds', quantity: 1, grams: 12 })).toBe('1 × 10 almonds')
  })

  it('shows grams when the entry was weighed', () => {
    expect(entryServingText({ serving_label: null, quantity: 1.5, grams: 150 })).toBe('150 g')
  })

  it('shows nothing for a quick add', () => {
    expect(entryServingText({ serving_label: null, quantity: 1, grams: null })).toBeNull()
  })
})

describe('formatKcal', () => {
  it('rounds to a whole kcal with thousands separators', () => {
    expect(formatKcal(185.8)).toBe('186')
    expect(formatKcal(161.4)).toBe('161')
    expect(formatKcal(1234.5)).toBe('1,235')
  })
})

describe('formatProtein', () => {
  it('shows at most one decimal', () => {
    expect(formatProtein(6.333333)).toBe('6.3 g protein')
    expect(formatProtein(11.2)).toBe('11.2 g protein')
    expect(formatProtein(12)).toBe('12 g protein')
  })
})

describe('kcalAgainstTarget', () => {
  it('rounds and separates thousands on both sides', () => {
    expect(kcalAgainstTarget(1950.4, 2200)).toBe('1,950 / 2,200 kcal')
  })

  it('shows the total alone without a target', () => {
    expect(kcalAgainstTarget(1950.4, null)).toBe('1,950 kcal')
  })
})

describe('proteinAgainstTarget', () => {
  it('keeps one decimal on the amount eaten', () => {
    expect(proteinAgainstTarget(140.36, 160)).toBe('140.4 / 160 g protein')
  })

  it('shows the total alone without a target', () => {
    expect(proteinAgainstTarget(140, null)).toBe('140 g protein')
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

describe('data credits', () => {
  it('adds Open Food Facts to the credit on Add food, where scanned products show up', () => {
    expect(ADD_FOOD_CREDIT).toBe('Food data: Indian Nutrient Databank (INDB), ICMR-NIN IFCT 2017, USDA FoodData Central, Open Food Facts.')
  })

  it('keeps the diary footer credit unchanged', () => {
    expect(DATA_CREDIT).toBe('Food data: Indian Nutrient Databank (INDB), ICMR-NIN IFCT 2017, USDA FoodData Central.')
  })
})
