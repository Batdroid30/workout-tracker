'use client'

import { useState, type FormEvent } from 'react'
import { BottomSheet, Button, Input } from '@/components/ui'
import { useOnlineAction } from '@/hooks/useOnlineAction'
import { useToast } from '@/providers/ToastProvider'
import { saveMealAction } from '@/app/(app)/nutrition/actions'
import type { SavedMealInput } from '@/lib/nutrition/schemas'

interface SaveMealSheetProps {
  defaultName: string
  items: SavedMealInput['items']
  onClose: () => void
}

const MAX_NAME_LENGTH = 60

export function SaveMealSheet({ defaultName, items, onClose }: SaveMealSheetProps) {
  const [name, setName] = useState(defaultName)
  const toast = useToast()
  const { run, isPending } = useOnlineAction({ onError: toast.error })
  const trimmedName = name.trim()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saved = await run(() => saveMealAction({ name: trimmedName, items }))
    if (saved) onClose()
  }

  return (
    <BottomSheet isOpen onClose={onClose} title="Save as meal">
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="t-label text-secondary">Name</span>
          <Input
            className="mt-1"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={event => setName(event.target.value)}
            autoFocus
          />
        </label>
        <p className="t-caption">
          {items.length} {items.length === 1 ? 'food' : 'foods'} from this meal. Quick adds aren&apos;t saved.
        </p>
        <Button type="submit" loading={isPending} disabled={trimmedName.length === 0}>
          Save meal
        </Button>
      </form>
    </BottomSheet>
  )
}
