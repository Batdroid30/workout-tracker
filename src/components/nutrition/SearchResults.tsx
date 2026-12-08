import { Button } from '@/components/ui'
import type { FoodSearchState } from '@/lib/nutrition/food-search'
import type { Food } from '@/types/nutrition'
import { FoodResultRow } from './FoodResultRow'

interface SearchResultsProps {
  state: FoodSearchState
  onPick: (food: Food) => void
  onRetry: () => void
}

function StatusLine({ children }: { children: string }) {
  return <p className="t-caption px-1 py-3" role="status">{children}</p>
}

// A failed search isn't a write, so it gets a quiet line with a retry here instead of a toast.
function SearchError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <StatusLine>Couldn&apos;t search.</StatusLine>
      <Button variant="ghost" fullWidth={false} onClick={onRetry}>Try again</Button>
    </div>
  )
}

// While a new query loads, the previous results stay up so the list doesn't flicker.
export function SearchResults({ state, onPick, onRetry }: SearchResultsProps) {
  if (state.status === 'idle') return null
  if (state.status === 'error') return <SearchError onRetry={onRetry} />
  const foods = state.foods ?? []
  if (state.status === 'loading' && foods.length === 0) return <StatusLine>Searching…</StatusLine>
  if (foods.length === 0) return <StatusLine>No foods match. Try another name, or create the food.</StatusLine>
  return (
    <ul className="divide-y divide-border" aria-busy={state.status === 'loading'}>
      {foods.map(food => <FoodResultRow key={food.id} food={food} onPick={onPick} />)}
    </ul>
  )
}
