import { entryServingText, formatKcal, formatProtein } from '@/lib/nutrition/labels'
import type { FoodLogEntry } from '@/types/nutrition'

interface EntryRowProps {
  entry: FoodLogEntry
  onOpen: (entry: FoodLogEntry) => void
}

export function EntryRow({ entry, onOpen }: EntryRowProps) {
  const servingText = entryServingText(entry)
  const meta = [servingText, formatProtein(entry.protein_g)].filter(Boolean).join(' · ')

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(entry)}
        className="focus-ring flex min-h-11 w-full items-center gap-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1">
          {/* Hidden prefix rather than aria-label, so screen readers still hear the serving and kcal. */}
          <span className="t-body-sm block truncate text-primary">
            <span className="sr-only">Edit </span>
            {entry.name}
          </span>
          <span className="t-caption block truncate">{meta}</span>
        </span>
        <span className="t-value-sm shrink-0">
          {formatKcal(entry.kcal)}
          <span className="t-caption text-secondary"> kcal</span>
        </span>
      </button>
    </li>
  )
}
