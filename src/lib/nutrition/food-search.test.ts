import { describe, expect, it } from 'vitest'
import { acceptOutcome, outcomeForNewQuery, searchStateFor, type SearchOutcome } from './food-search'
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
  servings: [],
}

const ROTI_RESULTS: SearchOutcome = { query: 'roti', foods: [ROTI] }
const FAILED: SearchOutcome = { query: 'roti', foods: null }

describe('searchStateFor', () => {
  it('shows the tabs for a cleared or one-character query', () => {
    expect(searchStateFor('', ROTI_RESULTS)).toEqual({ status: 'idle' })
    expect(searchStateFor('r', ROTI_RESULTS)).toEqual({ status: 'idle' })
  })

  it('shows the results for the current query', () => {
    expect(searchStateFor('roti', ROTI_RESULTS)).toEqual({ status: 'done', foods: [ROTI] })
  })

  it('keeps the previous results while a new query loads', () => {
    expect(searchStateFor('rotis', ROTI_RESULTS)).toEqual({ status: 'loading', foods: [ROTI] })
  })

  it('loads with nothing to show before the first results', () => {
    expect(searchStateFor('roti', null)).toEqual({ status: 'loading', foods: null })
    expect(searchStateFor('rotis', FAILED)).toEqual({ status: 'loading', foods: null })
  })

  it('reports a failure for the current query', () => {
    expect(searchStateFor('roti', FAILED)).toEqual({ status: 'error' })
  })
})

describe('acceptOutcome', () => {
  it('takes a response for the latest query', () => {
    expect(acceptOutcome('roti', null, ROTI_RESULTS)).toBe(ROTI_RESULTS)
  })

  it('ignores a stale response for an older query', () => {
    const current: SearchOutcome = { query: 'roti', foods: [] }
    expect(acceptOutcome('roti', current, { query: 'rot', foods: [ROTI] })).toBe(current)
  })
})

describe('outcomeForNewQuery', () => {
  it('keeps results so they can stay on screen while the next query loads', () => {
    expect(outcomeForNewQuery(ROTI_RESULTS)).toBe(ROTI_RESULTS)
  })

  it('drops a failure so retyping the same query searches again', () => {
    expect(outcomeForNewQuery(FAILED)).toBeNull()
  })
})
