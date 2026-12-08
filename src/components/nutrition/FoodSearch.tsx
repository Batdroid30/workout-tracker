'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui'
import { useFoodSearch } from '@/hooks/useFoodSearch'
import { MIN_SEARCH_LENGTH } from '@/lib/nutrition/food-search'
import type { RecentFood } from '@/lib/data/nutrition'
import type { FoodPick } from '@/lib/nutrition/entry-edit'
import type { Food, SavedMeal } from '@/types/nutrition'
import { FoodBrowser } from './FoodBrowser'
import { SearchResults } from './SearchResults'

interface BrowseModeProps {
  recents: RecentFood[]
  savedMeals: SavedMeal[]
  myFoods: Food[]
  onPickFood: (pick: FoodPick) => void
  onPickSavedMeal: (meal: SavedMeal) => void
}

// Pick mode only searches, for choosing a single food (a saved meal's items).
interface PickModeProps {
  onPick: (food: Food) => void
}

type FoodSearchProps = BrowseModeProps | PickModeProps

function BeforeSearch(props: FoodSearchProps) {
  if ('onPick' in props) return <p className="t-caption px-1 py-3">Type a food&apos;s name to find it.</p>
  return <FoodBrowser {...props} />
}

// Until the lifter has typed enough to search, the Recent / Saved meals / My foods lists show instead.
export function FoodSearch(props: FoodSearchProps) {
  const [query, setQuery] = useState('')
  const search = useFoodSearch(query)
  const isSearching = query.trim().length >= MIN_SEARCH_LENGTH
  const pickFood = (food: Food) => ('onPick' in props ? props.onPick(food) : props.onPickFood({ food }))

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-tertiary" aria-hidden="true" />
        <Input
          type="search"
          className="pl-10"
          placeholder="Search foods"
          aria-label="Search foods"
          value={query}
          maxLength={80}
          onChange={event => setQuery(event.target.value)}
        />
      </div>
      {isSearching
        ? <SearchResults state={search.state} onPick={pickFood} onRetry={search.retry} canCreateFood={!('onPick' in props)} />
        : <BeforeSearch {...props} />}
    </div>
  )
}
