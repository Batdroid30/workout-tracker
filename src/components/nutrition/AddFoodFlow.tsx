'use client'

import { useState } from 'react'
import { Plus, Zap } from 'lucide-react'
import { Button } from '@/components/ui'
import { useAddFoodActions, type AddFoodActions } from '@/hooks/useAddFoodActions'
import type { RecentFood } from '@/lib/data/nutrition'
import type { FoodPick } from '@/lib/nutrition/entry-edit'
import type { DiaryTarget } from '@/lib/nutrition/food-forms'
import type { Food, SavedMeal } from '@/types/nutrition'
import { CreateFoodSheet } from './CreateFoodSheet'
import { FoodSearch } from './FoodSearch'
import { QuantitySheet } from './QuantitySheet'
import { QuickAddSheet } from './QuickAddSheet'

type OpenSheet =
  | { kind: 'quantity'; pick: FoodPick }
  | { kind: 'quickAdd' }
  | { kind: 'createFood' }

interface AddFoodFlowProps {
  target: DiaryTarget
  recents: RecentFood[]
  savedMeals: SavedMeal[]
  myFoods: Food[]
}

interface ActiveSheetProps {
  sheet: OpenSheet
  target: DiaryTarget
  actions: AddFoodActions
  onOpen: (sheet: OpenSheet) => void
  onClose: () => void
}

// A food created here goes straight into the quantity sheet, so it's logged in the same flow.
function ActiveSheet({ sheet, target, actions, onOpen, onClose }: ActiveSheetProps) {
  const { isBusy } = actions
  if (sheet.kind === 'quickAdd') {
    return <QuickAddSheet target={target} isPending={isBusy} onSubmit={actions.quickAdd} onClose={onClose} />
  }
  if (sheet.kind === 'createFood') {
    const openQuantity = (food: Food) => onOpen({ kind: 'quantity', pick: { food } })
    return <CreateFoodSheet isPending={isBusy} onSubmit={input => actions.createFood(input, openQuantity)} onClose={onClose} />
  }
  const { food, serving, quantity } = sheet.pick
  return (
    <QuantitySheet
      key={food.id}
      food={food}
      initialServing={serving}
      initialQuantity={quantity}
      isPending={isBusy}
      onConfirm={amount => actions.addFood(food, amount)}
      onClose={onClose}
    />
  )
}

export function AddFoodFlow({ target, recents, savedMeals, myFoods }: AddFoodFlowProps) {
  const actions = useAddFoodActions(target)
  const [sheet, setSheet] = useState<OpenSheet | null>(null)

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" leadingIcon={<Zap className="h-4 w-4" aria-hidden="true" />} onClick={() => setSheet({ kind: 'quickAdd' })}>
          Quick add
        </Button>
        <Button variant="secondary" leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setSheet({ kind: 'createFood' })}>
          Create food
        </Button>
      </div>
      <FoodSearch
        recents={recents}
        savedMeals={savedMeals}
        myFoods={myFoods}
        onPickFood={pick => setSheet({ kind: 'quantity', pick })}
        onPickSavedMeal={meal => { void actions.logSavedMeal(meal) }}
      />
      {sheet && (
        <ActiveSheet sheet={sheet} target={target} actions={actions} onOpen={setSheet} onClose={() => setSheet(null)} />
      )}
    </>
  )
}
