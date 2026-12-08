import type { Food } from '@/types/nutrition'

export const MIN_SEARCH_LENGTH = 2

// foods is null when the search failed.
export interface SearchOutcome {
  query: string
  foods: Food[] | null
}

// While loading, foods holds the previous results so the list doesn't flicker between keystrokes.
export type FoodSearchState =
  | { status: 'idle' }
  | { status: 'loading'; foods: Food[] | null }
  | { status: 'done'; foods: Food[] }
  | { status: 'error' }

// query is already trimmed; outcome is the last response that was accepted.
export function searchStateFor(query: string, outcome: SearchOutcome | null): FoodSearchState {
  if (query.length < MIN_SEARCH_LENGTH) return { status: 'idle' }
  if (outcome?.query !== query) return { status: 'loading', foods: outcome?.foods ?? null }
  return outcome.foods ? { status: 'done', foods: outcome.foods } : { status: 'error' }
}

// A slow response for an older query must not replace what the latest query shows.
export function acceptOutcome(
  latestQuery: string,
  current: SearchOutcome | null,
  incoming: SearchOutcome,
): SearchOutcome | null {
  return incoming.query === latestQuery ? incoming : current
}

// Results stay on screen while the next query loads; a failure is dropped so the same query is searched again.
export function outcomeForNewQuery(outcome: SearchOutcome | null): SearchOutcome | null {
  return outcome?.foods ? outcome : null
}
