'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Card, getButtonClassName } from '@/components/ui'
import { useOnlineAction } from '@/hooks/useOnlineAction'
import { useToast } from '@/providers/ToastProvider'
import { copyMealAction } from '@/app/(app)/nutrition/actions'
import { shiftDate } from '@/lib/nutrition/dates'
import { MEAL_LABELS } from '@/lib/nutrition/labels'
import { sumMacros } from '@/lib/nutrition/macros'
import { savableMealItems } from '@/lib/nutrition/meal-items'
import type { Food, FoodLogEntry, Meal } from '@/types/nutrition'
import { EntryRow } from './EntryRow'
import { EntrySheet } from './EntrySheet'
import { MealMenu, type MealMenuItem } from './MealMenu'
import { SaveMealSheet } from './SaveMealSheet'

interface MealSectionProps {
  meal: Meal
  entries: FoodLogEntry[]
  date: string
  // True when yesterday has entries for this meal, so copying has something to copy.
  hasYesterday: boolean
  // The foods behind this meal's entries, for the serving picker in the entry sheet.
  foods?: Food[]
}

// A null handler hides its item: nothing to copy, or nothing that can be saved.
function mealMenuItems({ onCopy, onSave }: {
  onCopy: (() => void) | null
  onSave: (() => void) | null
}): MealMenuItem[] {
  const items: MealMenuItem[] = []
  if (onCopy) items.push({ label: 'Copy from yesterday', onSelect: onCopy })
  if (onSave) items.push({ label: 'Save as meal', onSelect: onSave })
  return items
}

function MealKcal({ entries }: { entries: FoodLogEntry[] }) {
  return (
    <span className="t-value-sm">
      {sumMacros(entries).kcal.toLocaleString('en-GB')}
      <span className="t-caption text-secondary"> kcal</span>
    </span>
  )
}

export function MealSection({ meal, entries, date, hasYesterday, foods = [] }: MealSectionProps) {
  const [openEntry, setOpenEntry] = useState<FoodLogEntry | null>(null)
  const [isSavingMeal, setIsSavingMeal] = useState(false)
  const toast = useToast()
  const { run, isPending } = useOnlineAction({ onError: toast.error })
  const label = MEAL_LABELS[meal]
  const savableItems = savableMealItems(entries)

  const menuItems = mealMenuItems({
    onCopy: hasYesterday
      ? () => { void run(() => copyMealAction({ from: shiftDate(date, -1), to: date, meal })) }
      : null,
    onSave: savableItems.length > 0 ? () => setIsSavingMeal(true) : null,
  })
  const openFood = foods.find(food => food.id === openEntry?.food_id) ?? null

  return (
    <Card as="section" aria-labelledby={`meal-${meal}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={`meal-${meal}`} className="t-title-3">{label}</h2>
        <div className="flex items-center gap-1">
          {entries.length > 0 && <MealKcal entries={entries} />}
          <MealMenu mealLabel={label} items={menuItems} disabled={isPending} />
        </div>
      </div>
      {entries.length > 0 && (
        <ul className="mt-1 divide-y divide-border">
          {entries.map(entry => <EntryRow key={entry.id} entry={entry} onOpen={setOpenEntry} />)}
        </ul>
      )}
      <Link
        href={`/nutrition/add?date=${date}&meal=${meal}`}
        className={`${getButtonClassName({ variant: 'ghost', fullWidth: false })} mt-1`}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add food
      </Link>
      {openEntry && <EntrySheet entry={openEntry} food={openFood} onClose={() => setOpenEntry(null)} />}
      {isSavingMeal && (
        <SaveMealSheet defaultName={label} items={savableItems} onClose={() => setIsSavingMeal(false)} />
      )}
    </Card>
  )
}
