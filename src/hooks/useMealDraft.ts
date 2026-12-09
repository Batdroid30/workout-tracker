'use client'

import { useRef, useState } from 'react'
import type { EntryAmount } from '@/lib/nutrition/entry-edit'
import { draftItemsFromMeal, moveDraftItem, updateDraftItem, type MealDraftItem } from '@/lib/nutrition/meal-items'
import type { Food, SavedMeal } from '@/types/nutrition'

export interface MealDraft {
  name: string
  items: MealDraftItem[]
  setName: (name: string) => void
  addItem: (food: Food, amount: EntryAmount) => void
  updateItem: (key: string, amount: EntryAmount) => void
  moveItem: (index: number, offset: -1 | 1) => void
  removeItem: (key: string) => void
}

// The saved meal being edited, held locally until the lifter saves it.
export function useMealDraft(meal: SavedMeal | null): MealDraft {
  const [name, setName] = useState(meal?.name ?? '')
  const [items, setItems] = useState(() => draftItemsFromMeal(meal))
  // Added items need a stable React key before they have a stored id.
  const nextKey = useRef(0)

  function addItem(food: Food, amount: EntryAmount): void {
    nextKey.current += 1
    const key = `new-${nextKey.current}`
    setItems(current => [...current, { key, food, ...amount }])
  }

  return {
    name,
    items,
    setName,
    addItem,
    updateItem: (key, amount) => setItems(current => updateDraftItem(current, key, amount)),
    moveItem: (index, offset) => setItems(current => moveDraftItem(current, index, index + offset)),
    removeItem: key => setItems(current => current.filter(item => item.key !== key)),
  }
}
