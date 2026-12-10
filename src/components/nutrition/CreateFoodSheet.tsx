'use client'

import { useState, type FormEvent } from 'react'
import { BottomSheet, Button, ToggleChip } from '@/components/ui'
import {
  createFoodInput,
  hasPartialServing,
  nutrientsChanged,
  type CreateFoodFields,
  type FoodPrefill,
} from '@/lib/nutrition/food-forms'
import type { CreateFoodInput } from '@/lib/nutrition/schemas'
import { FormField } from './FormField'
import { MacroFields } from './MacroFields'

interface CreateFoodSheetProps {
  // The parent runs the write and closes the sheet only when it succeeds, so a failure keeps the form.
  isPending: boolean
  onSubmit: (input: CreateFoodInput) => void
  onClose: () => void
  // Set after a barcode scan: the sheet starts filled in and saves the barcode with the food.
  prefill?: FoodPrefill
}

type Basis = CreateFoodFields['basis']

const EMPTY_FIELDS: CreateFoodFields = {
  name: '',
  basis: 'per100g',
  servingLabel: '',
  servingGrams: '',
  kcal: '',
  protein: '',
  carbs: '',
  fat: '',
}

const MISSING_LABELS: Record<FoodPrefill['missing'][number], string> = { carbs_g: 'Carbs', fat_g: 'Fat' }

const PREFILL_NOTES = {
  off: 'From Open Food Facts. Check against the label.',
  notFound: "Not found. Type the values from the label and we'll remember this barcode.",
} as const

const OFF_CREDIT = 'Product data © Open Food Facts contributors (ODbL)'

function PrefillNote({ prefill }: { prefill: FoodPrefill }) {
  const missing = prefill.missing.map(key => MISSING_LABELS[key]).join(' and ')
  return (
    <div className="space-y-1">
      <p className="t-body-sm text-secondary">{prefill.fromOff ? PREFILL_NOTES.off : PREFILL_NOTES.notFound}</p>
      {missing && <p className="t-caption">{missing} not on Open Food Facts — check the label.</p>}
    </div>
  )
}

// Edited numbers are the lifter's own, so they lose the Open Food Facts label; the barcode stays either way.
function withBarcode(input: CreateFoodInput, prefill: FoodPrefill | undefined, fields: CreateFoodFields): CreateFoodInput {
  if (!prefill) return input
  const isFromOff = prefill.fromOff && !nutrientsChanged(prefill.fields, fields)
  return { ...input, barcode: prefill.barcode, source: isFromOff ? 'off' : 'user' }
}

const BASIS_OPTIONS: { basis: Basis; label: string }[] = [
  { basis: 'per100g', label: 'Per 100 g' },
  { basis: 'perServing', label: 'Per serving' },
]

function BasisPicker({ selected, onSelect }: { selected: Basis; onSelect: (basis: Basis) => void }) {
  return (
    <div>
      <p className="t-label text-secondary">Values are</p>
      <div className="mt-2 flex gap-2">
        {BASIS_OPTIONS.map(({ basis, label }) => (
          <ToggleChip key={basis} selected={selected === basis} onClick={() => onSelect(basis)}>
            {label}
          </ToggleChip>
        ))}
      </div>
    </div>
  )
}

// Per-serving values need the serving to convert from; per-100 g foods may add one for convenience.
function ServingFields({ fields, onChange }: {
  fields: CreateFoodFields
  onChange: (key: 'servingLabel' | 'servingGrams', value: string) => void
}) {
  const isOptional = fields.basis === 'per100g'
  const suffix = isOptional ? ' (optional)' : ''
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label={`Serving${suffix}`}
          placeholder="1 bowl"
          maxLength={30}
          value={fields.servingLabel}
          onChange={event => onChange('servingLabel', event.target.value)}
        />
        <FormField
          label={`Grams${suffix}`}
          inputMode="decimal"
          placeholder="150"
          value={fields.servingGrams}
          onChange={event => onChange('servingGrams', event.target.value)}
        />
      </div>
      {isOptional && hasPartialServing(fields) && (
        <p className="t-caption">Add both a serving name and its grams, or leave both blank.</p>
      )}
    </div>
  )
}

export function CreateFoodSheet({ isPending, onSubmit, onClose, prefill }: CreateFoodSheetProps) {
  const [fields, setFields] = useState(prefill?.fields ?? EMPTY_FIELDS)
  const input = createFoodInput(fields)
  const update = (key: Exclude<keyof CreateFoodFields, 'basis'>, value: string) => setFields({ ...fields, [key]: value })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (input) onSubmit(withBarcode(input, prefill, fields))
  }

  return (
    <BottomSheet isOpen onClose={onClose} title="Create food">
      <form onSubmit={handleSubmit} className="space-y-4">
        {prefill && <PrefillNote prefill={prefill} />}
        <FormField label="Name" maxLength={80} value={fields.name} onChange={event => update('name', event.target.value)} />
        <BasisPicker selected={fields.basis} onSelect={basis => setFields({ ...fields, basis })} />
        <ServingFields fields={fields} onChange={update} />
        <MacroFields values={fields} onChange={update} />
        <p className="t-caption">Saved to My foods, then you choose how much to add.</p>
        {prefill?.fromOff && <p className="t-caption text-tertiary">{OFF_CREDIT}</p>}
        <Button type="submit" loading={isPending} disabled={!input}>Create food</Button>
      </form>
    </BottomSheet>
  )
}
