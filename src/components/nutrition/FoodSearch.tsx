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

interface FoodSearchProps {
  recents: RecentFood[]
  savedMeals: SavedMeal[]
  myFoods: Food[]
  onPickFood: (pick: FoodPick) => void
  onPickSavedMeal: (meal: SavedMeal) => void
}

// Until the lifter has typed enough to search, the Recent / Saved meals / My foods lists show instead.
export function FoodSearch({ onPickFood, ...lists }: FoodSearchProps) {
  const [query, setQuery] = useState('')
  const search = useFoodSearch(query)
  const isSearching = query.trim().length >= MIN_SEARCH_LENGTH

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
        ? <SearchResults state={search.state} onPick={food => onPickFood({ food })} onRetry={search.retry} />
        : <FoodBrowser {...lists} onPickFood={onPickFood} />}
    </div>
  )
}
