import Link from 'next/link'
import { formatKcal } from '@/lib/nutrition/labels'
import { savedMealMacros } from '@/lib/nutrition/meal-items'
import type { SavedMeal } from '@/types/nutrition'

// onPick for choosing a meal (the add-food lists); href for opening it (the saved meals list).
type SavedMealRowProps = { meal: SavedMeal } & ({ onPick: (meal: SavedMeal) => void } | { href: string })

const ROW_CLASS = 'focus-ring flex min-h-12 w-full items-center gap-3 py-2 text-left'

function RowContent({ meal }: { meal: SavedMeal }) {
  const itemCount = meal.items.length
  const { kcal } = savedMealMacros(meal)
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="t-body-sm block truncate text-primary">{meal.name}</span>
        <span className="t-caption block truncate">{itemCount} {itemCount === 1 ? 'food' : 'foods'}</span>
      </span>
      <span className="t-value-sm shrink-0">
        {formatKcal(kcal)}
        <span className="t-caption text-secondary"> kcal</span>
      </span>
    </>
  )
}

export function SavedMealRow(props: SavedMealRowProps) {
  const { meal } = props
  return (
    <li>
      {'href' in props ? (
        <Link href={props.href} className={ROW_CLASS}><RowContent meal={meal} /></Link>
      ) : (
        <button type="button" onClick={() => props.onPick(meal)} className={ROW_CLASS}>
          <RowContent meal={meal} />
        </button>
      )}
    </li>
  )
}
