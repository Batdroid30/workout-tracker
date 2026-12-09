'use client'

import { useState } from 'react'
import { MoreVertical } from 'lucide-react'
import { IconButton } from '@/components/ui'

export interface MealMenuItem {
  label: string
  onSelect: () => void
}

interface MealMenuProps {
  mealLabel: string
  items: MealMenuItem[]
  disabled?: boolean
}

export function MealMenu({ mealLabel, items, disabled = false }: MealMenuProps) {
  const [isOpen, setIsOpen] = useState(false)
  if (items.length === 0) return null

  function select(item: MealMenuItem) {
    setIsOpen(false)
    item.onSelect()
  }

  return (
    <div className="relative">
      <IconButton
        aria-label={`More for ${mealLabel.toLowerCase()}`}
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setIsOpen(open => !open)}
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </IconButton>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} aria-hidden="true" />
          <div className="absolute right-0 top-full z-20 mt-1 w-52 overflow-hidden rounded-control border border-border-strong bg-surface-raised shadow-[var(--shadow-overlay)]">
            {items.map(item => (
              <button
                key={item.label}
                type="button"
                onClick={() => select(item)}
                className="t-body-sm flex min-h-11 w-full items-center px-4 text-left text-primary transition-colors hover:bg-surface"
              >
                {item.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
