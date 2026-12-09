import Link from 'next/link'
import { ChevronRight, Flame } from 'lucide-react'
import { Card } from '@/components/ui'
import { MissingTargetsPrompt } from '@/components/nutrition/MissingTargetsPrompt'
import { formatGrams, formatKcal } from '@/lib/nutrition/labels'
import { resolveNutritionTargets, type ResolvedTargets } from '@/lib/nutrition/targets'
import type { Profile, TrainingPhase } from '@/types/database'

interface NutritionTargetsCardProps {
  profile: Profile | null
  latestWeightKg: number | null
}

const PHASE_LABEL: Record<TrainingPhase, string> = {
  bulking: 'Bulk',
  cutting: 'Cut',
  maingaining: 'Maingain',
}

// Custom targets don't come from the phase or the weight, so naming them would mislead.
function targetsCaption(targets: ResolvedTargets, trainingPhase: TrainingPhase | null, latestWeightKg: number | null): string {
  if (targets.isCustom) return 'Custom targets'
  const phase = `${PHASE_LABEL[trainingPhase ?? 'maingaining']} phase`
  return latestWeightKg === null ? phase : `${phase} · ${latestWeightKg} kg`
}

export function NutritionTargetsCard({ profile, latestWeightKg }: NutritionTargetsCardProps) {
  const targets = resolveNutritionTargets(profile, latestWeightKg)

  return (
    <Card as="section">
      <div className="flex items-center justify-between">
        <h3 className="t-title-3">Nutrition targets</h3>
        <Flame className="w-4 h-4 text-caution" aria-hidden="true" />
      </div>
      {targets ? (
        <>
          <p className="t-caption mt-1">{targetsCaption(targets, profile?.training_phase ?? null, latestWeightKg)}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <dd className="t-value">{formatKcal(targets.calories)}</dd>
              <dt className="t-caption">kcal/day</dt>
            </div>
            <div>
              <dd className="t-value">{formatGrams(targets.proteinG)}g</dd>
              <dt className="t-caption">protein/day</dt>
            </div>
          </dl>
        </>
      ) : (
        <MissingTargetsPrompt className="mt-1" />
      )}
      <Link href="/nutrition" className="focus-ring mt-2 -ml-1 inline-flex min-h-11 items-center gap-1 rounded px-1 text-sm font-medium text-primary">
        Open food diary
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </Card>
  )
}
