import { savedMealMacros } from '@/lib/nutrition/meal-items'
import type { SavedMeal } from '@/types/nutrition'

interface SavedMealRowProps {
  meal: SavedMeal
  onPick: (meal: SavedMeal) => void
}

export function SavedMealRow({ meal, onPick }: SavedMealRowProps) {
  const itemCount = meal.items.length
  const { kcal } = savedMealMacros(meal)

  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(meal)}
        className="focus-ring flex min-h-12 w-full items-center gap-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="t-body-sm block truncate text-primary">{meal.name}</span>
          <span className="t-caption block truncate">{itemCount} {itemCount === 1 ? 'food' : 'foods'}</span>
        </span>
        <span className="t-value-sm shrink-0">
          {kcal.toLocaleString('en-GB')}
          <span className="t-caption text-secondary"> kcal</span>
        </span>
      </button>
    </li>
  )
}
