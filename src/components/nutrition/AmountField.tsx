'use client'

import { NumberStepper } from '@/components/ui'
import { editGrams, stepperLimits, type EntryEdit } from '@/lib/nutrition/entry-edit'

interface AmountFieldProps {
  edit: EntryEdit
  // False when there is no food behind the entry, so its serving has no known weight.
  showGrams: boolean
  onChange: (amount: number) => void
}

// Stepping from a typed value like 1.37 drifts (0.8700000000000001); two decimals is plenty.
function roundAmount(amount: number): number {
  return Math.round(amount * 100) / 100
}

export function AmountField({ edit, showGrams, onChange }: AmountFieldProps) {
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
