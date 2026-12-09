import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { diaryDayLabel } from '@/lib/nutrition/dates'
import { kcalAgainstTarget, proteinAgainstTarget } from '@/lib/nutrition/labels'
import type { DayTotal } from '@/lib/nutrition/history'
import type { ResolvedTargets } from '@/lib/nutrition/targets'

interface HistoryDayRowProps {
  day: DayTotal
  targets: ResolvedTargets | null
  today: string
}

// Decorative: the numbers beside it carry the same information for screen readers.
// Over target just fills the bar; it never changes colour.
function CalorieBar({ kcal, target }: { kcal: number; target: number }) {
  const percent = target > 0 ? Math.min(100, (kcal / target) * 100) : 0
  return (
    <span className="mt-2 block h-1 overflow-hidden rounded-pill bg-surface-raised" aria-hidden="true">
      <span className="block h-full rounded-pill bg-primary" style={{ width: `${percent}%` }} />
    </span>
  )
}

function LoggedDayTotals({ day, targets }: Pick<HistoryDayRowProps, 'day' | 'targets'>) {
  return (
    <>
      <span className="t-value-sm block">{kcalAgainstTarget(day.kcal, targets?.calories ?? null)}</span>
      <span className="t-caption block text-secondary">
        {proteinAgainstTarget(day.protein_g, targets?.proteinG ?? null)}
      </span>
      {targets && <CalorieBar kcal={day.kcal} target={targets.calories} />}
    </>
  )
}

export function HistoryDayRow({ day, targets, today }: HistoryDayRowProps) {
  const isLogged = day.entryCount > 0
  return (
    <li>
      <Link href={`/nutrition?date=${day.date}`} className="focus-ring flex min-h-12 items-center gap-3 py-3">
        <span className="min-w-0 flex-1">
          <span className="t-body-sm block text-primary">{diaryDayLabel(day.date, today)}</span>
          {isLogged
            ? <LoggedDayTotals day={day} targets={targets} />
            : <span className="t-caption block text-tertiary">Not logged</span>}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-tertiary" aria-hidden="true" />
      </Link>
    </li>
  )
}
