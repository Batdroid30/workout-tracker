'use client'

import { useState, type Dispatch, type SetStateAction } from 'react'
import { Plus, ScanBarcode, Zap } from 'lucide-react'
import { Button } from '@/components/ui'
import { useAddFoodActions, type AddFoodActions } from '@/hooks/useAddFoodActions'
import type { RecentFood } from '@/lib/data/nutrition'
import type { BarcodeLookup } from '@/lib/nutrition/barcode'
import type { FoodPick } from '@/lib/nutrition/entry-edit'
import { prefillFromLookup, type DiaryTarget, type FoodPrefill } from '@/lib/nutrition/food-forms'
import type { Food, SavedMeal } from '@/types/nutrition'
import { BarcodeScannerSheet } from './BarcodeScannerSheet'
import { CreateFoodSheet } from './CreateFoodSheet'
import { FoodSearch } from './FoodSearch'
import { QuantitySheet } from './QuantitySheet'
import { QuickAddSheet } from './QuickAddSheet'

type OpenSheet =
  | { kind: 'quantity'; pick: FoodPick }
  | { kind: 'quickAdd' }
  | { kind: 'createFood'; prefill?: FoodPrefill }
  | { kind: 'scan' }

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
  onOpen: Dispatch<SetStateAction<OpenSheet | null>>
  onClose: () => void
}

// A food you saved before goes straight to its amount; anything else is checked in Create food first.
function sheetForLookup(lookup: BarcodeLookup): OpenSheet {
  if (lookup.kind === 'own') return { kind: 'quantity', pick: { food: lookup.food } }
  return { kind: 'createFood', prefill: prefillFromLookup(lookup) }
}

// A food created here goes straight into the quantity sheet, so it's logged in the same flow.
function ActiveSheet({ sheet, target, actions, onOpen, onClose }: ActiveSheetProps) {
  const { isBusy } = actions
  if (sheet.kind === 'quickAdd') {
    return <QuickAddSheet target={target} isPending={isBusy} onSubmit={actions.quickAdd} onClose={onClose} />
  }
  if (sheet.kind === 'scan') {
    // Only while the scanner is still open: a slow lookup must not replace a sheet the lifter moved on to.
    const openResult = (lookup: BarcodeLookup) => onOpen(current => (current?.kind === 'scan' ? sheetForLookup(lookup) : current))
    const lookUp = (code: string) => actions.lookupBarcode(code, openResult)
    return <BarcodeScannerSheet isLookingUp={isBusy} onCode={lookUp} onClose={onClose} />
  }
  if (sheet.kind === 'createFood') {
    const openQuantity = (food: Food) => onOpen({ kind: 'quantity', pick: { food } })
    return (
      <CreateFoodSheet
        prefill={sheet.prefill}
        isPending={isBusy}
        onSubmit={input => actions.createFood(input, openQuantity)}
        onClose={onClose}
      />
    )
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
      <Button variant="secondary" leadingIcon={<ScanBarcode className="h-4 w-4" aria-hidden="true" />} onClick={() => { if (actions.canScan()) setSheet({ kind: 'scan' }) }}>
        Scan barcode
      </Button>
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
