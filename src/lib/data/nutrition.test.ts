import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: vi.fn() }))

import { getSupabaseServer } from '@/lib/supabase/server'
import { DatabaseError } from '@/lib/errors'
import { createFood, getDayTotals, getFirstLoggedDate, searchFoods, toEntry, toFood, updatedGrams } from './nutrition'

// Every builder method returns the query; awaiting the query resolves to the canned response.
// The client must not be thenable itself, or awaiting getSupabaseServer() would unwrap it.
function mockQueryResult(response: { data: unknown[] | null; error: unknown }): void {
  const query: Record<string, unknown> = {}
  for (const method of ['select', 'eq', 'gte', 'lte', 'order', 'limit']) {
    query[method] = vi.fn(() => query)
  }
  query.then = (resolve: (value: typeof response) => unknown) => resolve(response)
  const client = { from: vi.fn(() => query) }
  vi.mocked(getSupabaseServer).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof getSupabaseServer>>)
}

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

describe('getDayTotals', () => {
  it('totals each day in the range and counts unlogged days as zero entries', async () => {
    mockQueryResult({
      data: [
        { logged_on: '2026-12-01', kcal: '500', protein_g: '30', carbs_g: '50', fat_g: '10' },
        { logged_on: '2026-12-01', kcal: 250, protein_g: 10, carbs_g: 20, fat_g: 5 },
      ],
      error: null,
    })
    await expect(getDayTotals('user-totals', '2026-12-01', '2026-12-02')).resolves.toEqual([
      { date: '2026-12-01', entryCount: 2, kcal: 750, protein_g: 40 },
      { date: '2026-12-02', entryCount: 0, kcal: 0, protein_g: 0 },
    ])
  })

  it('throws rather than total a response that may have been cut short', async () => {
    const row = { logged_on: '2026-12-01', kcal: 1, protein_g: 0, carbs_g: 0, fat_g: 0 }
    mockQueryResult({ data: Array.from({ length: 1000 }, () => row), error: null })
    await expect(getDayTotals('user-capped', '2026-12-01', '2026-12-20')).rejects.toThrow(DatabaseError)
  })
})

describe('getFirstLoggedDate', () => {
  it('returns the earliest logged date', async () => {
    mockQueryResult({ data: [{ logged_on: '2026-11-03' }], error: null })
    await expect(getFirstLoggedDate('user-first')).resolves.toBe('2026-11-03')
  })

  it('returns null when nothing has been logged', async () => {
    mockQueryResult({ data: [], error: null })
    await expect(getFirstLoggedDate('user-empty')).resolves.toBeNull()
  })
})

describe('updatedGrams', () => {
  const entry = {
    id: '44444444-4444-4444-8444-444444444444',
    logged_on: '2026-12-06',
    meal: 'lunch' as const,
    food_id: null,
    name: 'Deleted food',
    serving_label: '1 bowl',
    quantity: 2,
    grams: 300,
    kcal: 400,
    protein_g: 20,
    carbs_g: 50,
    fat_g: 10,
  }
  // The client always sends grams; a food-less edit ignores them.
  const input = { id: entry.id, serving_label: '1 bowl', quantity: 3, grams: 999 }

  it('takes the weight from the edit when the food still exists', () => {
    expect(updatedGrams({ ...entry, food_id: '11111111-1111-4111-8111-111111111111' }, { ...input, grams: 450 })).toBe(450)
  })

  it('scales the stored weight when the food is gone', () => {
    expect(updatedGrams(entry, input)).toBe(450)
  })

  it('keeps a quick add weightless', () => {
    expect(updatedGrams({ ...entry, grams: null }, input)).toBeNull()
  })
})

// Each from() call gets its own query, resolving to the next canned response in order.
function mockQuerySequence(responses: { data: unknown; error: unknown }[]): Record<string, ReturnType<typeof vi.fn>>[] {
  const queries: Record<string, ReturnType<typeof vi.fn>>[] = []
  const client = {
    from: vi.fn(() => {
      const response = responses[queries.length]
      const query: Record<string, unknown> = {}
      for (const method of ['select', 'insert', 'eq', 'single', 'maybeSingle']) query[method] = vi.fn(() => query)
      query.then = (resolve: (value: typeof response) => unknown) => resolve(response)
      queries.push(query as Record<string, ReturnType<typeof vi.fn>>)
      return query
    }),
  }
  vi.mocked(getSupabaseServer).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof getSupabaseServer>>)
  return queries
}

const SCANNED_INPUT = {
  name: 'MuscleBlaze Whey',
  basis: 'per100g' as const,
  kcal: 391.6,
  protein_g: 70,
  carbs_g: 9.5,
  fat_g: 5.2,
  barcode: '8906116953181',
  source: 'off' as const,
}

describe('createFood with a barcode', () => {
  it('saves the barcode and source, never source_ref', async () => {
    const queries = mockQuerySequence([{ data: { ...FOOD_ROW, source: 'off', food_servings: undefined }, error: null }])
    await expect(createFood('user-scan', SCANNED_INPUT)).resolves.toMatchObject({ alreadySaved: false })
    const payload = queries[0].insert.mock.calls[0][0]
    expect(payload).toMatchObject({ barcode: '8906116953181', source: 'off', created_by: 'user-scan' })
    expect(payload).not.toHaveProperty('source_ref')
  })

  it('returns the food already saved with that barcode on a duplicate', async () => {
    mockQuerySequence([
      { data: null, error: { code: '23505', message: 'duplicate key' } },
      { data: { ...FOOD_ROW, name: 'Earlier whey' }, error: null },
    ])
    await expect(createFood('user-scan', SCANNED_INPUT)).resolves.toMatchObject({ alreadySaved: true, food: { name: 'Earlier whey' } })
  })
})
