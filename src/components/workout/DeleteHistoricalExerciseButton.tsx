'use client'

import { Trash2, Loader2 } from 'lucide-react'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useDialog } from '@/providers/DialogProvider'
import { deleteHistoricalExerciseAction } from '@/app/(app)/workout/[id]/actions'

export function DeleteHistoricalExerciseButton({ workoutExerciseId, workoutId }: { workoutExerciseId: string, workoutId: string }) {
  const [isPending, startTransition] = useTransition()
  const dialog = useDialog()
  const router = useRouter()

  const handleDelete = async () => {
    const confirmed = await dialog.confirm({
      title: 'Delete Exercise',
      description: 'Are you sure you want to remove this exercise from the workout history?',
      danger: true,
      confirmText: 'Delete'
    })

    if (!confirmed) return

    startTransition(async () => {
      try {
        const { prError } = await deleteHistoricalExerciseAction(workoutExerciseId)
        router.refresh()
        if (prError) dialog.alert({ title: 'Exercise removed', description: prError })
      } catch (err: unknown) {
        dialog.alert({ title: 'Error', description: err instanceof Error ? err.message : 'An unexpected error occurred.' })
      }
    })
  }

  return (
    <button 
      onClick={handleDelete}
      disabled={isPending}
      aria-label="Remove exercise from this workout"
      className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-tertiary transition-colors hover:text-negative disabled:opacity-50"
    >
      {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
    </button>
  )
}
