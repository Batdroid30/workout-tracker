import { ToggleChip } from '@/components/ui'
import type { ServingOption } from '@/lib/nutrition/entry-edit'

interface ServingPickerProps {
  options: ServingOption[]
  selected: ServingOption
  onSelect: (option: ServingOption) => void
}

export function ServingPicker({ options, selected, onSelect }: ServingPickerProps) {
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
