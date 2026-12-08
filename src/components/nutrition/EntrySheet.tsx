'use client'

import { useState } from 'react'
import { BottomSheet, Button, NumberStepper, ToggleChip } from '@/components/ui'
import { useOnlineAction } from '@/hooks/useOnlineAction'
import { deleteEntryAction, updateEntryAction } from '@/app/(app)/nutrition/actions'
import { gramsFor } from '@/lib/nutrition/macros'
import {
  entryUpdateInput,
  initialEntryEdit,
  previewEntryMacros,
  servingOptionsFor,
  type EntryEdit,
  type ServingOption,
} from '@/lib/nutrition/entry-edit'
import type { Food, FoodLogEntry, Macros } from '@/types/nutrition'

interface EntrySheetProps {
  entry: FoodLogEntry
  // null for quick adds and foods that were deleted: only the quantity can change then.
  food: Food | null
  onClose: () => void
}

const QUANTITY_STEP = 0.5
// Low enough for a 10 g weighed portion (0.1 × 100 g); the schema allows anything above 0.
const MIN_QUANTITY = 0.1
const MAX_QUANTITY = 50

// Stepping 0.5 from a derived value like 1.37 drifts (0.8700000000000001); two decimals is plenty.
function roundQuantity(quantity: number): number {
  return Math.round(quantity * 100) / 100
}

function ServingPicker({ options, selected, onSelect }: {
  options: ServingOption[]
  selected: ServingOption
  onSelect: (option: ServingOption) => void
}) {
  return (
    <div>
      <p className="t-label text-secondary">Serving</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map(option => (
          <ToggleChip key={option.text} selected={option === selected} onClick={() => onSelect(option)}>
            {option.text}
          </ToggleChip>
        ))}
      </div>
    </div>
  )
}

function MacroPreview({ macros }: { macros: Macros }) {
  const cells = [
    { label: 'Calories', value: macros.kcal.toLocaleString('en-GB'), unit: 'kcal' },
    { label: 'Protein', value: macros.protein_g, unit: 'g' },
    { label: 'Carbs', value: macros.carbs_g, unit: 'g' },
    { label: 'Fat', value: macros.fat_g, unit: 'g' },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-control bg-surface-raised p-3" aria-live="polite">
      {cells.map(cell => (
        <div key={cell.label}>
          <dt className="t-label text-secondary">{cell.label}</dt>
          <dd className="t-value-sm">
            {cell.value}
            <span className="t-caption text-secondary"> {cell.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function EntrySheet({ entry, food, onClose }: EntrySheetProps) {
  const [options] = useState(() => (food ? servingOptionsFor(food, entry) : []))
  const [edit, setEdit] = useState<EntryEdit>(() => initialEntryEdit(entry, options))
  const { run, isPending, error } = useOnlineAction()
  const totalGrams = food ? Math.round(gramsFor(edit.quantity, edit.option.grams)) : null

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
          <ServingPicker options={options} selected={edit.option} onSelect={option => setEdit({ ...edit, option })} />
        )}
        <div>
          <p className="t-label text-secondary">Quantity{totalGrams !== null && ` · ${totalGrams} g`}</p>
          <div className="mt-2">
            <NumberStepper
              value={edit.quantity}
              step={QUANTITY_STEP}
              min={MIN_QUANTITY}
              max={MAX_QUANTITY}
              onChange={quantity => setEdit({ ...edit, quantity: roundQuantity(quantity) })}
            />
          </div>
        </div>
        <MacroPreview macros={previewEntryMacros(entry, food, edit)} />
        {error && <p role="alert" className="t-caption text-negative">{error}</p>}
        <div className="space-y-3">
          <Button onClick={handleSave} loading={isPending}>Save</Button>
          <Button variant="destructive" onClick={handleDelete} disabled={isPending}>Delete</Button>
        </div>
      </div>
    </BottomSheet>
  )
}
