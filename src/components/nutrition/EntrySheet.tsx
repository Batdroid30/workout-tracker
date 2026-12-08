'use client'

import { useState } from 'react'
import { BottomSheet, Button, NumberStepper, ToggleChip } from '@/components/ui'
import { useOnlineAction } from '@/hooks/useOnlineAction'
import { deleteEntryAction, updateEntryAction } from '@/app/(app)/nutrition/actions'
import { useToast } from '@/providers/ToastProvider'
import {
  editGrams,
  entryUpdateInput,
  initialEntryEdit,
  previewEntryMacros,
  servingOptionsFor,
  stepperLimits,
  switchServing,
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

// Stepping from a typed value like 1.37 drifts (0.8700000000000001); two decimals is plenty.
function roundAmount(amount: number): number {
  return Math.round(amount * 100) / 100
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
          <ToggleChip key={option.key} selected={option.key === selected.key} onClick={() => onSelect(option)}>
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

function AmountField({ edit, showGrams, onChange }: {
  edit: EntryEdit
  showGrams: boolean
  onChange: (amount: number) => void
}) {
  const isGrams = edit.option.kind === 'grams'
  const { step, min, max } = stepperLimits(edit.option)
  const label = isGrams ? 'Weight in grams' : `Quantity${showGrams ? ` · ${Math.round(editGrams(edit))} g` : ''}`
  return (
    <div>
      <p className="t-label text-secondary">{label}</p>
      <div className="mt-2">
        <NumberStepper
          value={edit.amount}
          step={step}
          min={min}
          max={max}
          inputMode="decimal"
          onChange={amount => onChange(roundAmount(amount))}
        />
      </div>
    </div>
  )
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
