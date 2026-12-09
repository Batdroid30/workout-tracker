'use client'

import { useRef } from 'react'
import { useDialog } from '@/providers/DialogProvider'

export type ConfirmOptions = Parameters<ReturnType<typeof useDialog>['confirm']>[0]

// Asks one question at a time. A ref, not state: a double tap lands in the same frame,
// before any state update renders, and would otherwise stack two dialogs.
export function useConfirmOnce(): (options: ConfirmOptions) => Promise<boolean> {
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
