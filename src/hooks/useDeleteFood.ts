'use client'

import { deleteFoodAction } from '@/app/(app)/nutrition/actions'
import { useConfirmOnce } from '@/hooks/useConfirmOnce'
import { OFFLINE_MESSAGE, isOffline, useOnlineAction } from '@/hooks/useOnlineAction'
import { useToast } from '@/providers/ToastProvider'
import type { Food } from '@/types/nutrition'

export interface DeleteFood {
  isPending: boolean
  remove: (food: Food) => Promise<void>
}

// Deletes one of the lifter's own foods. The action revalidates the diary, so the list
// refreshes by itself; a failure stays on screen as a toast.
export function useDeleteFood(): DeleteFood {
  const toast = useToast()
  const confirmOnce = useConfirmOnce()
  const { run, isPending } = useOnlineAction({ onError: toast.error })

  // Offline is caught before the dialog, so the lifter isn't asked to confirm something that can't run.
  async function remove(food: Food): Promise<void> {
    if (isOffline()) {
      toast.error(OFFLINE_MESSAGE)
      return
    }
    const confirmed = await confirmOnce({
      title: `Delete ${food.name}?`,
      description: 'It also comes out of any saved meals that use it. Days you already logged it on stay as they are.',
      confirmText: 'Delete',
      danger: true,
    })
    if (confirmed) await run(() => deleteFoodAction(food.id))
  }

  return { isPending, remove }
}
