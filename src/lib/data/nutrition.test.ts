import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: vi.fn() }))

import { getSupabaseServer } from '@/lib/supabase/server'
import { DatabaseError } from '@/lib/errors'
import { searchFoods, toEntry, toFood } from './nutrition'

const FOOD_ROW = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Paneer',
  aliases: ['cottage cheese'],
  source: 'indb',
  is_verified: true,
  created_by: null,
  kcal: '265.5',
  protein_g: '18.3',
  carbs_g: '1.2',
  fat_g: '20.8',
  fiber_g: null,
  food_servings: [{ id: '22222222-2222-4222-8222-222222222222', label: 'cube', grams: '25' }],
}

describe('toFood', () => {
  it('maps a joined row and turns numeric strings into numbers', () => {
    expect(toFood(FOOD_ROW)).toEqual({
      id: FOOD_ROW.id,
      name: 'Paneer',
      aliases: ['cottage cheese'],
      source: 'indb',
      is_verified: true,
      created_by: null,
      kcal: 265.5,
      protein_g: 18.3,
      carbs_g: 1.2,
      fat_g: 20.8,
      fiber_g: null,
      servings: [{ id: '22222222-2222-4222-8222-222222222222', label: 'cube', grams: 25 }],
    })
  })

  it('throws a DatabaseError on a row missing kcal', () => {
    const { kcal: _kcal, ...withoutKcal } = FOOD_ROW
    expect(() => toFood(withoutKcal)).toThrow(DatabaseError)
  })
})

describe('toEntry', () => {
  it('maps a row', () => {
    expect(toEntry({
      id: '33333333-3333-4333-8333-333333333333',
      logged_on: '2026-12-06',
      meal: 'lunch',
      food_id: null,
      name: 'Quick add',
      serving_label: null,
      quantity: '1',
      grams: null,
      kcal: '450',
      protein_g: '30.5',
      carbs_g: '40',
      fat_g: '10',
    })).toEqual({
      id: '33333333-3333-4333-8333-333333333333',
      logged_on: '2026-12-06',
      meal: 'lunch',
      food_id: null,
      name: 'Quick add',
      serving_label: null,
      quantity: 1,
      grams: null,
      kcal: 450,
      protein_g: 30.5,
      carbs_g: 40,
      fat_g: 10,
    })
  })
})

describe('searchFoods', () => {
  it('returns [] for a query under 2 characters without touching the database', async () => {
    await expect(searchFoods('user-1', 'a')).resolves.toEqual([])
    expect(getSupabaseServer).not.toHaveBeenCalled()
  })
})
