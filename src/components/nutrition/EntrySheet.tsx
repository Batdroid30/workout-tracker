'use client'

import { useState } from 'react'
import { BottomSheet, Button } from '@/components/ui'
import { useOnlineAction } from '@/hooks/useOnlineAction'
import { deleteEntryAction, updateEntryAction } from '@/app/(app)/nutrition/actions'
import { useToast } from '@/providers/ToastProvider'
import {
  entryUpdateInput,
  initialEntryEdit,
  previewEntryMacros,
  servingOptionsFor,
  switchServing,
  type EntryEdit,
} from '@/lib/nutrition/entry-edit'
import type { Food, FoodLogEntry } from '@/types/nutrition'
import { AmountField } from './AmountField'
import { MacroPreview } from './MacroPreview'
import { ServingPicker } from './ServingPicker'

interface EntrySheetProps {
  entry: FoodLogEntry
  // null for quick adds and foods that were deleted: only the quantity can change then.
  food: Food | null
  onClose: () => void
}

export function EntrySheet({ entry, food, onClose }: EntrySheetProps) {
  const toast = useToast()
  const [options] = useState(() => (food ? servingOptionsFor(food, entry) : []))
  const [edit, setEdit] = useState<EntryEdit>(() => initialEntryEdit(entry, options))
  const { run, isPending } = useOnlineAction({ onError: toast.error })

  async function handleSave() {
    if (await run(() => updateEntryAction(entryUpdateInput(entry, food, edit)))) onClose()
  }

  async function handleDelete() {
    if (await run(() => deleteEntryAction(entry.id))) onClose()
  }

  return (
    <BottomSheet isOpen onClose={onClose} title={entry.name}>
      <div className="space-y-5">
        {options.length > 0 && (
          <ServingPicker options={options} selected={edit.option} onSelect={option => setEdit(switchServing(edit, option))} />
        )}
        <AmountField edit={edit} showGrams={food !== null} onChange={amount => setEdit({ ...edit, amount })} />
        <MacroPreview macros={previewEntryMacros(entry, food, edit)} />
        <div className="space-y-3">
          <Button onClick={handleSave} loading={isPending}>Save</Button>
          <Button variant="destructive" onClick={handleDelete} disabled={isPending}>Delete</Button>
        </div>
      </div>
    </BottomSheet>
  )
}
