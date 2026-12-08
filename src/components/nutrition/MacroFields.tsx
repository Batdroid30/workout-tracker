import type { QuickAddFields } from '@/lib/nutrition/food-forms'
import { FormField } from './FormField'

export type MacroFieldValues = Pick<QuickAddFields, 'kcal' | 'protein' | 'carbs' | 'fat'>

interface MacroFieldsProps {
  values: MacroFieldValues
  onChange: (key: keyof MacroFieldValues, value: string) => void
}

const OPTIONAL_MACROS = [
  { key: 'protein', label: 'Protein (g)' },
  { key: 'carbs', label: 'Carbs (g)' },
  { key: 'fat', label: 'Fat (g)' },
] as const

// Calories are required; the macros may be left blank and count as zero.
export function MacroFields({ values, onChange }: MacroFieldsProps) {
  return (
    <div className="space-y-4">
      <FormField
        label="Calories (kcal)"
        inputMode="decimal"
        required
        value={values.kcal}
        onChange={event => onChange('kcal', event.target.value)}
      />
      <div className="grid grid-cols-3 gap-3">
        {OPTIONAL_MACROS.map(({ key, label }) => (
          <FormField
            key={key}
            label={label}
            inputMode="decimal"
            placeholder="0"
            value={values[key]}
            onChange={event => onChange(key, event.target.value)}
          />
        ))}
      </div>
    </div>
  )
}
