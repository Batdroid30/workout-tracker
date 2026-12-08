import Link from 'next/link'
import { Card } from '@/components/ui'
import type { ResolvedTargets } from '@/lib/nutrition/targets'
import type { Macros } from '@/types/nutrition'

interface DaySummaryCardProps {
  totals: Macros
  targets: ResolvedTargets | null
}

interface TargetRowProps {
  label: string
  eaten: number
  target: number
  unit: string
  isHero?: boolean
}

function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-GB')
}

// Going over is information, not failure, so it reads as neutral text (no red).
function remainingText(eaten: number, target: number, unit: string): string {
  const difference = Math.round(target - eaten)
  const suffix = unit === 'kcal' ? '' : ` ${unit}`
  if (difference >= 0) return `${formatNumber(difference)}${suffix} left`
  return `${formatNumber(-difference)}${suffix} over`
}

function TargetRow({ label, eaten, target, unit, isHero = false }: TargetRowProps) {
  const percent = target > 0 ? Math.min(100, (eaten / target) * 100) : 0
  return (
    <div>
      <p className="t-label text-secondary">{label}</p>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <p>
          <span className={isHero ? 't-stat' : 't-value'}>{formatNumber(eaten)}</span>
          <span className="t-caption text-secondary"> / {formatNumber(target)} {unit}</span>
        </p>
        <p className="t-caption text-secondary">{remainingText(eaten, target, unit)}</p>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-pill bg-surface-raised"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.round(eaten)}
      >
        <div className="h-full rounded-pill bg-primary" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

function MacroTotal({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <div>
      <dt className="t-label text-secondary">{label}</dt>
      <dd className="t-value-sm">
        {formatNumber(value)}
        <span className="t-caption text-secondary"> {unit}</span>
      </dd>
    </div>
  )
}

function MissingTargetsPrompt() {
  return (
    <p className="t-body-sm mt-4">
      Add your height, age, sex and a bodyweight in{' '}
      <Link href="/account" className="font-medium text-primary underline underline-offset-4">your account</Link>{' '}
      to see calorie and protein targets.
    </p>
  )
}

export function DaySummaryCard({ totals, targets }: DaySummaryCardProps) {
  if (!targets) {
    return (
      <Card as="section" aria-label="Day summary">
        <dl className="grid grid-cols-2 gap-3">
          <MacroTotal label="Calories" value={totals.kcal} unit="kcal" />
          <MacroTotal label="Protein" value={totals.protein_g} unit="g" />
          <MacroTotal label="Carbs" value={totals.carbs_g} unit="g" />
          <MacroTotal label="Fat" value={totals.fat_g} unit="g" />
        </dl>
        <MissingTargetsPrompt />
      </Card>
    )
  }

  return (
    <Card as="section" aria-label="Day summary" className="space-y-4">
      <TargetRow label="Calories" eaten={totals.kcal} target={targets.calories} unit="kcal" isHero />
      <TargetRow label="Protein" eaten={totals.protein_g} target={targets.proteinG} unit="g" />
      <dl className="grid grid-cols-2 gap-3">
        <MacroTotal label="Carbs" value={totals.carbs_g} unit="g" />
        <MacroTotal label="Fat" value={totals.fat_g} unit="g" />
      </dl>
    </Card>
  )
}
