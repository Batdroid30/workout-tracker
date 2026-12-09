import Link from 'next/link'
import { Card } from '@/components/ui'
import { kcalAgainstTarget, proteinAgainstTarget } from '@/lib/nutrition/labels'
import type { averageLoggedDays } from '@/lib/nutrition/history'
import type { ResolvedTargets } from '@/lib/nutrition/targets'

interface HistoryAverageCardProps {
  average: ReturnType<typeof averageLoggedDays>
  targets: ResolvedTargets | null
}

function MissingTargetsPrompt() {
  return (
    <p className="t-body-sm mt-3">
      Add your height, age, sex and a bodyweight in{' '}
      <Link href="/account" className="font-medium text-primary underline underline-offset-4">your account</Link>{' '}
      to see calorie and protein targets.
    </p>
  )
}

export function HistoryAverageCard({ average, targets }: HistoryAverageCardProps) {
  return (
    <Card as="section" aria-labelledby="history-average-title">
      <h2 id="history-average-title" className="t-label text-secondary">7-day average</h2>
      {average ? (
        <>
          <p className="t-value mt-1">{kcalAgainstTarget(average.kcal, targets?.calories ?? null)}</p>
          <p className="t-caption text-secondary">{proteinAgainstTarget(average.protein_g, targets?.proteinG ?? null)}</p>
          <p className="t-caption mt-2 text-tertiary">
            From {average.loggedDays} logged {average.loggedDays === 1 ? 'day' : 'days'}. Days you didn&apos;t log are left out.
          </p>
        </>
      ) : (
        <p className="t-body-sm mt-1">Log a few days to see your average.</p>
      )}
      {!targets && <MissingTargetsPrompt />}
    </Card>
  )
}
