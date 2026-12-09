'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { searchFoodsAction } from '@/app/(app)/nutrition/actions'
import {
  MIN_SEARCH_LENGTH,
  acceptOutcome,
  outcomeForNewQuery,
  searchStateFor,
  type FoodSearchState,
  type SearchOutcome,
} from '@/lib/nutrition/food-search'
import type { Food } from '@/types/nutrition'

const SEARCH_DEBOUNCE_MS = 250

export interface FoodSearch {
  state: FoodSearchState
  retry: () => void
}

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
export function useFoodSearch(query: string): FoodSearch {
  const trimmed = query.trim()
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [shownQuery, setShownQuery] = useState(trimmed)
  const latestQuery = useRef(trimmed)

  // Adjusting state during render on a query change (React's pattern), so a failure isn't served again.
  if (trimmed !== shownQuery) {
    setShownQuery(trimmed)
    setOutcome(outcomeForNewQuery(outcome))
  }

  useEffect(() => {
    latestQuery.current = trimmed
    if (trimmed.length < MIN_SEARCH_LENGTH) return
    const timer = setTimeout(async () => {
      const incoming = { query: trimmed, foods: await fetchFoods(trimmed) }
      setOutcome(current => acceptOutcome(latestQuery.current, current, incoming))
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [trimmed, attempt])

  const retry = useCallback(() => {
    setOutcome(null)
    setAttempt(count => count + 1)
  }, [])

  return { state: searchStateFor(trimmed, outcome), retry }
}
