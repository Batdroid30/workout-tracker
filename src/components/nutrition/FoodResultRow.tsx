import { Chip } from '@/components/ui'
import { foodBadge, foodServingHint } from '@/lib/nutrition/labels'
import type { Food } from '@/types/nutrition'

interface FoodResultRowProps {
  food: Food
  onPick: (food: Food) => void
}

export function FoodResultRow({ food, onPick }: FoodResultRowProps) {
  const badge = foodBadge(food)
  const hint = foodServingHint(food)

  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(food)}
        className="focus-ring flex min-h-12 w-full items-center gap-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="t-body-sm block truncate text-primary">{food.name}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-2">
            <span className="t-caption truncate">{hint.label}</span>
            {badge && <Chip>{badge}</Chip>}
          </span>
        </span>
        <span className="t-value-sm shrink-0">
          {hint.kcal.toLocaleString('en-GB')}
          <span className="t-caption text-secondary"> kcal</span>
        </span>
      </button>
    </li>
  )
}
