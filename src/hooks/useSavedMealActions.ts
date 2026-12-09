'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteSavedMealAction, saveMealAction } from '@/app/(app)/nutrition/actions'
import { useConfirmOnce } from '@/hooks/useConfirmOnce'
import { OFFLINE_MESSAGE, isOffline, useOnlineAction, type OnlineAction } from '@/hooks/useOnlineAction'
import { useToast } from '@/providers/ToastProvider'
import type { SavedMealInput } from '@/lib/nutrition/schemas'

const SAVED_MEALS_PATH = '/nutrition/meals'

export interface SavedMealActions {
  isBusy: boolean
  save: (input: SavedMealInput) => void
  remove: (name: string) => Promise<void>
}

// The writes behind the saved meal editor. Each returns to the list only when it succeeds,
// so a failed save keeps the editor filled in, with the reason in a toast.
export function useSavedMealActions(mealId: string | null): SavedMealActions {
  const router = useRouter()
  const toast = useToast()
  const confirmOnce = useConfirmOnce()
  const { run, isPending } = useOnlineAction({ onError: toast.error })
  // Stays true while the list loads, so a tap in that gap can't save or delete twice.
  const [isLeaving, setIsLeaving] = useState(false)

  async function runThenLeave(action: OnlineAction): Promise<void> {
    if (!(await run(action))) return
    setIsLeaving(true)
    router.push(SAVED_MEALS_PATH)
  }

  // Offline is caught before the dialog, so the lifter isn't asked to confirm something that can't run.
  async function remove(name: string): Promise<void> {
    if (!mealId) return
    if (isOffline()) {
      toast.error(OFFLINE_MESSAGE)
      return
    }
    const confirmed = await confirmOnce({
      title: `Delete ${name}?`,
      description: 'Days you already logged it on stay as they are.',
      confirmText: 'Delete',
      danger: true,
    })
    if (confirmed) await runThenLeave(() => deleteSavedMealAction(mealId))
  }

  return {
    isBusy: isPending || isLeaving,
    save: input => { void runThenLeave(() => saveMealAction(input, mealId ?? undefined)) },
    remove,
  }
}
