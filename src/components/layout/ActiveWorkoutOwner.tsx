'use client'

import { useEffect } from 'react'
import { useWorkoutStore } from '@/store/workout.store'

/** Drops a workout left on this device by a different account. */
export function ActiveWorkoutOwner({ userId }: { userId: string }) {
  useEffect(() => {
    useWorkoutStore.getState().claimForAccount(userId)
  }, [userId])

  return null
}
