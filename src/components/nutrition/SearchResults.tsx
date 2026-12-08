import type { FoodSearchState } from '@/hooks/useFoodSearch'
import type { Food } from '@/types/nutrition'
import { FoodResultRow } from './FoodResultRow'

interface SearchResultsProps {
  state: FoodSearchState
  onPick: (food: Food) => void
}

// A failed search isn't a write, so it gets a quiet line here instead of a toast.
const SEARCH_MESSAGES = {
  idle: null,
  loading: 'Searching…',
  error: "Couldn't search. Try again.",
  empty: 'No foods match. Try another name, or create the food.',
} as const

export function SearchResults({ state, onPick }: SearchResultsProps) {
  if (state.status !== 'done') {
    const message = SEARCH_MESSAGES[state.status]
    return message ? <p className="t-caption px-1 py-3" role="status">{message}</p> : null
  }
  if (state.foods.length === 0) return <p className="t-caption px-1 py-3" role="status">{SEARCH_MESSAGES.empty}</p>
  return (
    <ul className="divide-y divide-border">
      {state.foods.map(food => <FoodResultRow key={food.id} food={food} onPick={onPick} />)}
    </ul>
  )
}
