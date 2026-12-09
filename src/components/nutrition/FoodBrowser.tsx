'use client'

import { useState } from 'react'
import { useDeleteFood } from '@/hooks/useDeleteFood'
import { ToggleChip } from '@/components/ui'
import type { RecentFood } from '@/lib/data/nutrition'
import type { FoodPick } from '@/lib/nutrition/entry-edit'
import type { Food, SavedMeal } from '@/types/nutrition'
import { FoodResultRow } from './FoodResultRow'
import { SavedMealRow } from './SavedMealRow'

const BROWSE_TABS = [
  { key: 'recent', label: 'Recent' },
  { key: 'saved', label: 'Saved meals' },
  { key: 'mine', label: 'My foods' },
] as const

type BrowseTab = typeof BROWSE_TABS[number]['key']

const EMPTY_MESSAGES: Record<BrowseTab, string> = {
  recent: 'Foods you log show up here.',
  saved: 'No saved meals yet. Save one from a meal’s menu in the diary.',
  mine: 'Foods you create show up here.',
}

interface FoodListsProps {
  recents: RecentFood[]
  savedMeals: SavedMeal[]
  myFoods: Food[]
  onPickFood: (pick: FoodPick) => void
  onPickSavedMeal: (meal: SavedMeal) => void
}

function MyFoodRows({ myFoods, onPickFood }: Pick<FoodListsProps, 'myFoods' | 'onPickFood'>) {
  const deleteFood = useDeleteFood()
  return myFoods.map(food => (
    <FoodResultRow
      key={food.id}
      food={food}
      onPick={picked => onPickFood({ food: picked })}
      onDelete={doomed => { void deleteFood.remove(doomed) }}
      isDeleteDisabled={deleteFood.isPending}
    />
  ))
}

// A recent food opens at the amount it was last logged with.
function BrowseRows({ tab, recents, savedMeals, myFoods, onPickFood, onPickSavedMeal }: FoodListsProps & { tab: BrowseTab }) {
  if (tab === 'recent') {
    return recents.map(recent => (
      <FoodResultRow
        key={recent.food.id}
        food={recent.food}
        onPick={food => onPickFood({ food, serving: recent.serving_label, quantity: recent.quantity })}
      />
    ))
  }
  if (tab === 'saved') return savedMeals.map(meal => <SavedMealRow key={meal.id} meal={meal} onPick={onPickSavedMeal} />)
  return <MyFoodRows myFoods={myFoods} onPickFood={onPickFood} />
}

export function FoodBrowser(props: FoodListsProps) {
  const [tab, setTab] = useState<BrowseTab>('recent')
  const counts: Record<BrowseTab, number> = {
    recent: props.recents.length,
    saved: props.savedMeals.length,
    mine: props.myFoods.length,
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Browse foods">
        {BROWSE_TABS.map(({ key, label }) => (
          <ToggleChip key={key} selected={tab === key} onClick={() => setTab(key)} className="shrink-0">
            {label}
          </ToggleChip>
        ))}
      </div>
      {counts[tab] === 0
        ? <p className="t-caption px-1 py-3">{EMPTY_MESSAGES[tab]}</p>
        : <ul className="divide-y divide-border"><BrowseRows tab={tab} {...props} /></ul>}
    </div>
  )
}
