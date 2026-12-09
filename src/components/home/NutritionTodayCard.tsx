import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Card } from '@/components/ui'
import { MissingTargetsPrompt } from '@/components/nutrition/MissingTargetsPrompt'
import { kcalAgainstTarget, proteinAgainstTarget } from '@/lib/nutrition/labels'
import type { ResolvedTargets } from '@/lib/nutrition/targets'
import type { Macros } from '@/types/nutrition'

interface NutritionTodayCardProps {
  totals: Macros
  targets: ResolvedTargets | null
}

interface TargetLineProps {
  label: string
  text: string
  eaten: number
  target: number | null
}

// The bar stops at full: going over is shown by the numbers alone, in neutral text.
function TargetLine({ label, text, eaten, target }: TargetLineProps) {
  const percent = target ? Math.min(100, (eaten / target) * 100) : 0
  return (
    <div>
      <p className="t-caption">{label}</p>
      <p className="t-value-sm mt-0.5">{text}</p>
      {target !== null && (
        <div
          className="mt-1.5 h-1 overflow-hidden rounded-pill bg-surface-raised"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={target}
          aria-valuenow={Math.min(Math.round(eaten), target)}
          aria-valuetext={text}
        >
          <div className="h-full rounded-pill bg-primary" style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  )
}

export function NutritionTodayCard({ totals, targets }: NutritionTodayCardProps) {
  const calorieTarget = targets?.calories ?? null
  const proteinTarget = targets?.proteinG ?? null
  return (
    <Card as="section" aria-labelledby="nutrition-today-title">
      <h2 id="nutrition-today-title" className="t-title-3">Food today</h2>
      <div className="mt-3 space-y-3">
        <TargetLine label="Calories" text={kcalAgainstTarget(totals.kcal, calorieTarget)} eaten={totals.kcal} target={calorieTarget} />
        <TargetLine label="Protein" text={proteinAgainstTarget(totals.protein_g, proteinTarget)} eaten={totals.protein_g} target={proteinTarget} />
      </div>
      {!targets && <MissingTargetsPrompt className="mt-3" />}
      <Link href="/nutrition" className="focus-ring mt-2 -ml-1 inline-flex min-h-11 items-center gap-1 rounded px-1 text-sm font-medium text-primary">
        Open food diary
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </Card>
  )
}
