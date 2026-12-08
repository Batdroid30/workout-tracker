'use client'

import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button, IconButton } from '@/components/ui'
import { diaryDayLabel, diaryFullDate, shiftDate } from '@/lib/nutrition/dates'

interface DateNavProps {
  date: string
  today: string
}

// Today lives at the bare URL so the default view and the "Today" pill share one address.
function diaryHref(date: string, today: string): string {
  return date === today ? '/nutrition' : `/nutrition?date=${date}`
}

export function DateNav({ date, today }: DateNavProps) {
  const router = useRouter()
  const isToday = date === today

  return (
    <header className="flex items-center gap-2 pt-4">
      <IconButton aria-label="Previous day" onClick={() => router.push(diaryHref(shiftDate(date, -1), today))}>
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </IconButton>
      <div className="min-w-0 flex-1 text-center">
        <h1 className="t-title-1 truncate">{diaryDayLabel(date, today)}</h1>
        <p className="t-caption truncate">{diaryFullDate(date)}</p>
      </div>
      {!isToday && (
        <Button variant="secondary" fullWidth={false} onClick={() => router.push('/nutrition')}>
          Today
        </Button>
      )}
      {/* No future days: the next arrow stops at today. */}
      <IconButton
        aria-label="Next day"
        disabled={isToday}
        onClick={() => router.push(diaryHref(shiftDate(date, 1), today))}
      >
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </IconButton>
    </header>
  )
}
