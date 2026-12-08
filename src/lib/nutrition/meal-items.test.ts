import { describe, expect, it } from 'vitest'
import {
  canAddDraftItem,
  canSaveMealDraft,
  draftItemsFromMeal,
  moveDraftItem,
  savableMealItems,
  savedMealInputFromDraft,
  savedMealMacros,
  updateDraftItem,
  type MealDraftItem,
} from './meal-items'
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

const ROTI: Food = {
  id: 'food-roti', name: 'Roti', aliases: [], source: 'indb', is_verified: true, created_by: null,
  kcal: 300, protein_g: 9, carbs_g: 55, fat_g: 4, fiber_g: null, servings: [{ id: 's-1', label: '1 roti', grams: 40 }],
}
const DAL: Food = { ...ROTI, id: 'food-dal', name: 'Dal', servings: [] }

function draftItem(key: string, food: Food): MealDraftItem {
  return { key, food, serving_label: null, quantity: 1, grams: 100 }
}

describe('draftItemsFromMeal', () => {
  it('starts a new meal with no items', () => {
    expect(draftItemsFromMeal(null)).toEqual([])
  })

  it('keys each item by its stored id and keeps its amount', () => {
    const meal: SavedMeal = {
      id: 'meal-1',
      name: 'Usual breakfast',
      items: [{ id: 'item-1', food: ROTI, serving_label: '1 roti', quantity: 2, grams: 80, position: 0 }],
    }
    expect(draftItemsFromMeal(meal)).toEqual([
      { key: 'item-1', food: ROTI, serving_label: '1 roti', quantity: 2, grams: 80 },
    ])
  })
})

describe('moveDraftItem', () => {
  const items = [draftItem('a', ROTI), draftItem('b', DAL), draftItem('c', ROTI)]

  it('moves an item down and up', () => {
    expect(moveDraftItem(items, 0, 1).map(item => item.key)).toEqual(['b', 'a', 'c'])
    expect(moveDraftItem(items, 2, 1).map(item => item.key)).toEqual(['a', 'c', 'b'])
  })

  it('leaves the order alone when the move would go past either end', () => {
    expect(moveDraftItem(items, 0, -1).map(item => item.key)).toEqual(['a', 'b', 'c'])
    expect(moveDraftItem(items, 2, 3).map(item => item.key)).toEqual(['a', 'b', 'c'])
  })
})

describe('updateDraftItem', () => {
  it('changes only the matching item’s amount', () => {
    const items = [draftItem('a', ROTI), draftItem('b', DAL)]
    const updated = updateDraftItem(items, 'a', { serving_label: '1 roti', quantity: 3, grams: 120 })
    expect(updated[0]).toEqual({ key: 'a', food: ROTI, serving_label: '1 roti', quantity: 3, grams: 120 })
    expect(updated[1]).toBe(items[1])
  })
})

describe('canSaveMealDraft', () => {
  it('needs a name that is not blank and at least one item', () => {
    expect(canSaveMealDraft('Breakfast', [draftItem('a', ROTI)])).toBe(true)
    expect(canSaveMealDraft('   ', [draftItem('a', ROTI)])).toBe(false)
    expect(canSaveMealDraft('Breakfast', [])).toBe(false)
  })
})

describe('canAddDraftItem', () => {
  it('stops at 30 items', () => {
    const items = Array.from({ length: 30 }, (_, index) => draftItem(`item-${index}`, ROTI))
    expect(canAddDraftItem(items.slice(1))).toBe(true)
    expect(canAddDraftItem(items)).toBe(false)
  })
})

describe('savedMealInputFromDraft', () => {
  it('trims the name and sends items in their current order', () => {
    const items = [draftItem('b', DAL), { ...draftItem('a', ROTI), serving_label: '1 roti', quantity: 2, grams: 80 }]
    expect(savedMealInputFromDraft('  Usual breakfast ', items)).toEqual({
      name: 'Usual breakfast',
      items: [
        { food_id: 'food-dal', serving_label: null, quantity: 1, grams: 100 },
        { food_id: 'food-roti', serving_label: '1 roti', quantity: 2, grams: 80 },
      ],
    })
  })
})
