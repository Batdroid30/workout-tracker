'use client'

import { useCallback, useRef, useState } from 'react'
import { runAction } from '@/lib/run-action'
import type { ActionResult } from '@/lib/nutrition/action-result'

export const OFFLINE_MESSAGE = "You're offline. Food logging needs a connection."

// Server actions report failures as data (see ActionResult); plain async work may return nothing.
export type OnlineAction = () => Promise<ActionResult<unknown> | void>

export interface OnlineActionState {
  run: (action: OnlineAction) => Promise<boolean>
  isPending: boolean
  error: string | null
  clearError: () => void
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

// Turns a failed ActionResult into a throw so runAction reports both failure shapes the same way.
async function settle(action: OnlineAction): Promise<void> {
  const result = await action()
  if (result && !result.success) throw new Error(result.error)
}

// Runs a write from the diary screens: refuses offline (the form stays filled in),
// and ignores taps while a write is in flight so a double tap never logs twice.
export function useOnlineAction(): OnlineActionState {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A ref, not isPending: two taps in the same frame both see the stale state value.
  const inFlight = useRef(false)

  const run = useCallback(async (action: OnlineAction): Promise<boolean> => {
    if (inFlight.current) return false
    if (isOffline()) {
      setError(OFFLINE_MESSAGE)
      return false
    }
    inFlight.current = true
    setIsPending(true)
    setError(null)
    try {
      return await runAction(() => settle(action), setError)
    } finally {
      inFlight.current = false
      setIsPending(false)
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  return { run, isPending, error, clearError }
}
