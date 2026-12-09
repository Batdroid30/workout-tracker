'use client'

import { Button, Card } from '@/components/ui'
import { useOnlineAction } from '@/hooks/useOnlineAction'
import { useToast } from '@/providers/ToastProvider'
import { copyMealAction } from '@/app/(app)/nutrition/actions'
import { shiftDate } from '@/lib/nutrition/dates'
import type { ActionResult } from '@/lib/nutrition/action-result'
import type { Meal } from '@/types/nutrition'

interface EmptyDayPromptProps {
  date: string
  // Meals that have entries yesterday, in diary order. Empty hides the copy button.
  yesterdayMeals: Meal[]
}

// One meal at a time, stopping at the first failure so the message names what went wrong.
async function copyMeals(from: string, to: string, meals: Meal[]): Promise<ActionResult | void> {
  for (const meal of meals) {
    const result = await copyMealAction({ from, to, meal })
    if (!result.success) return result
  }
}

export function EmptyDayPrompt({ date, yesterdayMeals }: EmptyDayPromptProps) {
  const toast = useToast()
  const { run, isPending } = useOnlineAction({ onError: toast.error })
  const canCopy = yesterdayMeals.length > 0

  return (
    <Card>
      <p className="t-body-sm">Nothing logged yet. Add food to a meal below to start the day.</p>
      {canCopy && (
        <Button
          variant="secondary"
          className="mt-4"
          loading={isPending}
          onClick={() => { void run(() => copyMeals(shiftDate(date, -1), date, yesterdayMeals)) }}
        >
          Copy yesterday
        </Button>
      )}
    </Card>
  )
}
