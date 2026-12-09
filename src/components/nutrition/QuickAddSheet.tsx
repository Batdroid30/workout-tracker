'use client'

import { useState, type FormEvent } from 'react'
import { BottomSheet, Button } from '@/components/ui'
import { quickAddInput, type DiaryTarget, type QuickAddFields } from '@/lib/nutrition/food-forms'
import { MEAL_LABELS } from '@/lib/nutrition/labels'
import type { QuickAddInput } from '@/lib/nutrition/schemas'
import { FormField } from './FormField'
import { MacroFields } from './MacroFields'

interface QuickAddSheetProps {
  target: DiaryTarget
  // The parent runs the write and closes the sheet only when it succeeds, so a failure keeps the form.
  isPending: boolean
  onSubmit: (input: QuickAddInput) => void
  onClose: () => void
}

const EMPTY_FIELDS: QuickAddFields = { label: '', kcal: '', protein: '', carbs: '', fat: '' }

export function QuickAddSheet({ target, isPending, onSubmit, onClose }: QuickAddSheetProps) {
  const [fields, setFields] = useState(EMPTY_FIELDS)
  const input = quickAddInput(fields, target)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (input) onSubmit(input)
  }

  return (
    <BottomSheet isOpen onClose={onClose} title={`Quick add to ${MEAL_LABELS[target.meal]}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <MacroFields values={fields} onChange={(key, value) => setFields({ ...fields, [key]: value })} />
        <FormField
          label="Label (optional)"
          placeholder="Quick add"
          maxLength={80}
          value={fields.label}
          onChange={event => setFields({ ...fields, label: event.target.value })}
        />
        <Button type="submit" loading={isPending} disabled={!input}>Add</Button>
      </form>
    </BottomSheet>
  )
}
