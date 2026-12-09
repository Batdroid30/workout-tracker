'use client'

import { useState, type FormEvent } from 'react'
import { BottomSheet, Button, ToggleChip } from '@/components/ui'
import { createFoodInput, hasPartialServing, type CreateFoodFields } from '@/lib/nutrition/food-forms'
import type { CreateFoodInput } from '@/lib/nutrition/schemas'
import { FormField } from './FormField'
import { MacroFields } from './MacroFields'

interface CreateFoodSheetProps {
  // The parent runs the write and closes the sheet only when it succeeds, so a failure keeps the form.
  isPending: boolean
  onSubmit: (input: CreateFoodInput) => void
  onClose: () => void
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

export function CreateFoodSheet({ isPending, onSubmit, onClose }: CreateFoodSheetProps) {
  const [fields, setFields] = useState(EMPTY_FIELDS)
  const input = createFoodInput(fields)
  const update = (key: Exclude<keyof CreateFoodFields, 'basis'>, value: string) => setFields({ ...fields, [key]: value })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (input) onSubmit(input)
  }

  return (
    <BottomSheet isOpen onClose={onClose} title="Create food">
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Name" maxLength={80} value={fields.name} onChange={event => update('name', event.target.value)} />
        <BasisPicker selected={fields.basis} onSelect={basis => setFields({ ...fields, basis })} />
        <ServingFields fields={fields} onChange={update} />
        <MacroFields values={fields} onChange={update} />
        <p className="t-caption">Saved to My foods, then you choose how much to add.</p>
        <Button type="submit" loading={isPending} disabled={!input}>Create food</Button>
      </form>
    </BottomSheet>
  )
}
