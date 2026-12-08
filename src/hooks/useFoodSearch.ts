'use client'

import { useEffect, useRef, useState } from 'react'
import { searchFoodsAction } from '@/app/(app)/nutrition/actions'
import type { Food } from '@/types/nutrition'

export const MIN_SEARCH_LENGTH = 2
const SEARCH_DEBOUNCE_MS = 250

export type FoodSearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; foods: Food[] }
  | { status: 'error' }

// Results are kept with the query they answer, so a result for an older query never shows.
interface SearchOutcome {
  query: string
  foods: Food[] | null
}

const IDLE: FoodSearchState = { status: 'idle' }
const LOADING: FoodSearchState = { status: 'loading' }
const FAILED: FoodSearchState = { status: 'error' }

// null means the search failed; the server action has already logged its own failures.
async function fetchFoods(query: string): Promise<Food[] | null> {
  try {
    const result = await searchFoodsAction(query)
    return result.success ? result.data : null
  } catch (error: unknown) {
    console.error('Food search request failed:', error)
    return null
  }
}

// Searches 250 ms after typing stops, and only for 2+ characters.
export function useFoodSearch(query: string): FoodSearchState {
  const trimmed = query.trim()
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null)
  const latestQuery = useRef(trimmed)

  useEffect(() => {
    latestQuery.current = trimmed
    if (trimmed.length < MIN_SEARCH_LENGTH) return
    const timer = setTimeout(async () => {
      const foods = await fetchFoods(trimmed)
      // A slow response for an older query must not overwrite the newer one's results.
      if (latestQuery.current === trimmed) setOutcome({ query: trimmed, foods })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [trimmed])

  if (trimmed.length < MIN_SEARCH_LENGTH) return IDLE
  if (outcome?.query !== trimmed) return LOADING
  return outcome.foods ? { status: 'done', foods: outcome.foods } : FAILED
}
