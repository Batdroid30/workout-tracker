import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireAuth } from '@/lib/auth'
import { getLifterToday } from '@/lib/time-zone'
import { getDayTotals, getFirstLoggedDate } from '@/lib/data/nutrition'
import { getProfile } from '@/lib/data/profile'
import { getLatestBodyweight } from '@/lib/data/bodyweight'
import { isAfterDate, shiftDate } from '@/lib/nutrition/dates'
import { averageLoggedDays } from '@/lib/nutrition/history'
import { DateSchema } from '@/lib/nutrition/schemas'
import { resolveNutritionTargets } from '@/lib/nutrition/targets'
import { Card, getButtonClassName } from '@/components/ui'
import { BackButton } from '@/components/ui/BackButton'
import { HistoryAverageCard, HistoryDayRow } from '@/components/nutrition'

// 20 days stays far inside getDayTotals' limits: 400 days, and 1,000 entries (50 a day).
const PAGE_DAYS = 20
const AVERAGE_DAYS = 7

interface HistoryPageProps {
  searchParams: Promise<{ before?: string | string[] }>
}

// The first page ends today, so its exclusive upper bound is tomorrow; later bounds come from hand-edited URLs.
function resolveBefore(requested: string | string[] | undefined, tomorrow: string): string | null {
  if (requested === undefined) return tomorrow
  const parsed = DateSchema.safeParse(requested)
  if (!parsed.success || isAfterDate(parsed.data, tomorrow)) return null
  return parsed.data
}

export default async function NutritionHistoryPage({ searchParams }: HistoryPageProps) {
  const { userId } = await requireAuth()
  const today = await getLifterToday()
  const before = resolveBefore((await searchParams).before, shiftDate(today, 1))
  if (!before) redirect('/nutrition/history')

  const oldestShown = shiftDate(before, -PAGE_DAYS)
  const [pageDays, averageDays, firstLoggedDate, profile, latestBodyweight] = await Promise.all([
    getDayTotals(userId, oldestShown, shiftDate(before, -1)),
    getDayTotals(userId, shiftDate(today, 1 - AVERAGE_DAYS), today),
    getFirstLoggedDate(userId),
    getProfile(userId),
    getLatestBodyweight(userId),
  ])
  const targets = resolveNutritionTargets(profile, latestBodyweight?.weight_kg ?? null)
  const hasOlderDays = firstLoggedDate !== null && isAfterDate(oldestShown, firstLoggedDate)

  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-4">
      <header className="flex items-center gap-2 pt-4">
        <BackButton fallbackHref="/nutrition" />
        <h1 className="t-title-1 truncate">History</h1>
      </header>
      <HistoryAverageCard average={averageLoggedDays(averageDays)} targets={targets} />
      <Card padding="none" className="px-4">
        <ul className="divide-y divide-border">
          {[...pageDays].reverse().map(day => (
            <HistoryDayRow key={day.date} day={day} targets={targets} today={today} />
          ))}
        </ul>
      </Card>
      {hasOlderDays && (
        <Link href={`/nutrition/history?before=${oldestShown}`} className={getButtonClassName({ variant: 'secondary' })}>
          Load more
        </Link>
      )}
    </div>
  )
}
