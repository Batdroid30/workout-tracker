'use client'

import { useState } from 'react'
import { BottomSheet, Button } from '@/components/ui'
import { macrosForGrams } from '@/lib/nutrition/macros'
import {
  editGrams,
  entryAmount,
  initialFoodEdit,
  servingOptionsForFood,
  switchServing,
  type EntryAmount,
  type EntryEdit,
} from '@/lib/nutrition/entry-edit'
import type { Food } from '@/types/nutrition'
import { AmountField } from './AmountField'
import { MacroPreview } from './MacroPreview'
import { ServingPicker } from './ServingPicker'

interface QuantitySheetProps {
  food: Food
  // A serving label, or null for a weighed amount; initialQuantity is the stored quantity (grams / 100 when weighed).
  initialServing?: string | null
  initialQuantity?: number
  // The parent runs the write and closes the sheet only when it succeeds, so a failure keeps the amount.
  isPending?: boolean
  confirmLabel?: string
  onConfirm: (amount: EntryAmount) => void
  onClose: () => void
}

export function QuantitySheet({
  food,
  initialServing,
  initialQuantity,
  isPending = false,
  confirmLabel = 'Add',
  onConfirm,
  onClose,
}: QuantitySheetProps) {
  const [options] = useState(() => servingOptionsForFood(food))
  const [edit, setEdit] = useState<EntryEdit>(
    () => initialFoodEdit(options, { serving: initialServing, quantity: initialQuantity }),
  )

  return (
    <BottomSheet isOpen onClose={onClose} title={food.name}>
      <div className="space-y-5">
        <ServingPicker options={options} selected={edit.option} onSelect={option => setEdit(switchServing(edit, option))} />
        <AmountField edit={edit} showGrams onChange={amount => setEdit({ ...edit, amount })} />
        <MacroPreview macros={macrosForGrams(food, editGrams(edit))} />
        <Button onClick={() => onConfirm(entryAmount(edit))} loading={isPending}>{confirmLabel}</Button>
      </div>
    </BottomSheet>
  )
}
