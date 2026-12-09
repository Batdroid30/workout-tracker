'use client'

import { useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'
import { Button } from '@/components/ui'
import { FormField } from '@/components/nutrition/FormField'
import { useDialog } from '@/providers/DialogProvider'
import { saveTargetOverridesAction } from '@/app/(app)/nutrition/actions'
import { targetOverridesInput, type TargetOverrideFields } from '@/lib/nutrition/food-forms'
import { formatGrams, formatKcal } from '@/lib/nutrition/labels'
import type { ResolvedTargets } from '@/lib/nutrition/targets'
import type { Profile } from '@/types/database'

interface TargetOverridesFormProps {
  profile: Profile | null
  // Shown as placeholders, so a blank field visibly means "use this".
  calculatedTargets: ResolvedTargets | null
}

const SAVE_FAILED_MESSAGE = "Couldn't save your targets. Check your connection and try again."

function initialFields(profile: Profile | null): TargetOverrideFields {
  return {
    calories: profile?.calorie_target_override?.toString() ?? '',
    protein: profile?.protein_target_override?.toString() ?? '',
  }
}

export function TargetOverridesForm({ profile, calculatedTargets }: TargetOverridesFormProps) {
  const [fields, setFields] = useState(() => initialFields(profile))
  const [isSaving, setIsSaving] = useState(false)
  const dialog = useDialog()

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = targetOverridesInput(fields)
    if (!input.success) {
      dialog.alert({ title: 'Error', description: input.error })
      return
    }
    setIsSaving(true)
    try {
      const result = await saveTargetOverridesAction(input.data)
      if (result.success) dialog.alert({ title: 'Success', description: 'Targets updated!' })
      else dialog.alert({ title: 'Error', description: result.error })
    } catch (error: unknown) {
      console.error('saveTargetOverridesAction threw:', error)
      dialog.alert({ title: 'Error', description: SAVE_FAILED_MESSAGE })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="card p-4 space-y-4">
        <div>
          <h3 className="t-label">Set my own targets</h3>
          <p className="t-caption mt-1">Leave a field blank to use the calculated target.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            label="Calories (kcal)"
            inputMode="numeric"
            placeholder={calculatedTargets ? formatKcal(calculatedTargets.calories) : '800–6,000'}
            value={fields.calories}
            onChange={event => setFields({ ...fields, calories: event.target.value })}
          />
          <FormField
            label="Protein (g)"
            inputMode="numeric"
            placeholder={calculatedTargets ? formatGrams(calculatedTargets.proteinG) : '20–400'}
            value={fields.protein}
            onChange={event => setFields({ ...fields, protein: event.target.value })}
          />
        </div>
      </div>
      {/* Secondary: "Save changes" above is the screen's one primary button. */}
      <Button type="submit" variant="secondary" loading={isSaving} leadingIcon={<Save className="w-4 h-4" />}>
        {isSaving ? 'Saving...' : 'Save targets'}
      </Button>
    </form>
  )
}
