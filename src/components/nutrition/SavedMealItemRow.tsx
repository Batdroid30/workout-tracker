import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { IconButton } from '@/components/ui'
import { entryServingText } from '@/lib/nutrition/labels'
import { macrosForGrams } from '@/lib/nutrition/macros'
import type { MealDraftItem } from '@/lib/nutrition/meal-items'

interface SavedMealItemRowProps {
  item: MealDraftItem
  isFirst: boolean
  isLast: boolean
  onEdit: () => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}

// Tapping the food opens its amount; the icon buttons reorder or remove it.
export function SavedMealItemRow({ item, isFirst, isLast, onEdit, onMove, onRemove }: SavedMealItemRowProps) {
  const { name } = item.food
  const { kcal } = macrosForGrams(item.food, item.grams)

  return (
    <li className="flex min-h-14 items-center gap-1 pl-4 pr-1">
      <button type="button" onClick={onEdit} className="focus-ring min-w-0 flex-1 py-2 text-left">
        <span className="t-body-sm block truncate text-primary">{name}</span>
        <span className="t-caption block truncate">
          {entryServingText(item)} · {kcal.toLocaleString('en-GB')} kcal
        </span>
      </button>
      <IconButton aria-label={`Move ${name} up`} disabled={isFirst} onClick={() => onMove(-1)}>
        <ChevronUp className="h-5 w-5" aria-hidden="true" />
      </IconButton>
      <IconButton aria-label={`Move ${name} down`} disabled={isLast} onClick={() => onMove(1)}>
        <ChevronDown className="h-5 w-5" aria-hidden="true" />
      </IconButton>
      <IconButton aria-label={`Remove ${name}`} onClick={onRemove}>
        <X className="h-5 w-5" aria-hidden="true" />
      </IconButton>
    </li>
  )
}
