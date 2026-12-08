'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  addEntryAction,
  createFoodAction,
  logSavedMealAction,
  quickAddAction,
} from '@/app/(app)/nutrition/actions'
import { OFFLINE_MESSAGE, isOffline, useOnlineAction, type OnlineAction } from '@/hooks/useOnlineAction'
import { useDialog } from '@/providers/DialogProvider'
import { useToast } from '@/providers/ToastProvider'
import type { EntryAmount } from '@/lib/nutrition/entry-edit'
import type { DiaryTarget } from '@/lib/nutrition/food-forms'
import { MEAL_LABELS } from '@/lib/nutrition/labels'
import type { CreateFoodInput, QuickAddInput } from '@/lib/nutrition/schemas'
import type { Food, Meal, SavedMeal } from '@/types/nutrition'

export interface AddFoodActions {
  isBusy: boolean
  addFood: (food: Food, amount: EntryAmount) => void
  quickAdd: (input: QuickAddInput) => void
  logSavedMeal: (meal: SavedMeal) => Promise<void>
  createFood: (input: CreateFoodInput, onCreated: (food: Food) => void) => void
}

type ConfirmOptions = Parameters<ReturnType<typeof useDialog>['confirm']>[0]

function savedMealConfirmOptions(savedMeal: SavedMeal, meal: Meal): ConfirmOptions {
  const count = savedMeal.items.length
  return {
    title: `Log ${savedMeal.name}?`,
    description: `Adds its ${count} ${count === 1 ? 'food' : 'foods'} to ${MEAL_LABELS[meal]}.`,
    confirmText: 'Log meal',
  }
}

// Asks one question at a time. A ref, not state: a double tap lands in the same frame,
// before any state update renders, and would otherwise stack two dialogs.
function useConfirmOnce(): (options: ConfirmOptions) => Promise<boolean> {
  const dialog = useDialog()
  const isAsking = useRef(false)
  return async options => {
    if (isAsking.current) return false
    isAsking.current = true
    try {
      return await dialog.confirm(options)
    } finally {
      isAsking.current = false
    }
  }
}

// The writes behind the add-food screen. Each one returns to the diary day only when it succeeds,
// so a failed write leaves its sheet open and filled in, with the reason in a toast.
export function useAddFoodActions({ date, meal }: DiaryTarget): AddFoodActions {
  const router = useRouter()
  const toast = useToast()
  const confirmOnce = useConfirmOnce()
  const { run, isPending } = useOnlineAction({ onError: toast.error })
  // Stays true while the diary loads, so a tap in that gap can't log the same food twice.
  const [isLeaving, setIsLeaving] = useState(false)

  async function runThenReturn(action: OnlineAction): Promise<void> {
    if (!(await run(action))) return
    setIsLeaving(true)
    router.push(`/nutrition?date=${date}`)
  }

  // Offline is caught before the dialog, so the lifter isn't asked to confirm something that can't run.
  async function logSavedMeal(savedMeal: SavedMeal): Promise<void> {
    if (isOffline()) {
      toast.error(OFFLINE_MESSAGE)
      return
    }
    if (!(await confirmOnce(savedMealConfirmOptions(savedMeal, meal)))) return
    await runThenReturn(() => logSavedMealAction({ savedMealId: savedMeal.id, date, meal }))
  }

  return {
    isBusy: isPending || isLeaving,
    addFood: (food, amount) => {
      void runThenReturn(() => addEntryAction({ food_id: food.id, logged_on: date, meal, ...amount }))
    },
    quickAdd: input => { void runThenReturn(() => quickAddAction(input)) },
    logSavedMeal,
    createFood: (input, onCreated) => {
      void run(async () => {
        const result = await createFoodAction(input)
        if (result.success) onCreated(result.data)
        return result
      })
    },
  }
}
