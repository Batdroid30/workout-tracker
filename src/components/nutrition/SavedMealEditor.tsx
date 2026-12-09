'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { BottomSheet, Button, Card, Input } from '@/components/ui'
import { BackButton } from '@/components/ui/BackButton'
import { useMealDraft, type MealDraft } from '@/hooks/useMealDraft'
import { useSavedMealActions } from '@/hooks/useSavedMealActions'
import type { EntryAmount } from '@/lib/nutrition/entry-edit'
import { formatKcal, formatProtein } from '@/lib/nutrition/labels'
import {
  canAddDraftItem,
  canSaveMealDraft,
  mealItemsMacros,
  savedMealInputFromDraft,
  type MealDraftItem,
} from '@/lib/nutrition/meal-items'
import { MAX_SAVED_MEAL_NAME_LENGTH } from '@/lib/nutrition/schemas'
import type { Food, SavedMeal } from '@/types/nutrition'
import { FoodSearch } from './FoodSearch'
import { QuantitySheet } from './QuantitySheet'
import { SavedMealItemRow } from './SavedMealItemRow'

type EditorSheet =
  | { kind: 'search' }
  | { kind: 'add'; food: Food }
  | { kind: 'edit'; item: MealDraftItem }

interface EditorSheetProps {
  sheet: EditorSheet
  draft: MealDraft
  onOpen: (sheet: EditorSheet) => void
  onClose: () => void
}

// Picking a food moves on to its amount; the item only joins the meal once the amount is confirmed.
function ActiveSheet({ sheet, draft, onOpen, onClose }: EditorSheetProps) {
  if (sheet.kind === 'search') {
    return (
      <BottomSheet isOpen onClose={onClose} title="Add food">
        <FoodSearch onPick={food => onOpen({ kind: 'add', food })} />
      </BottomSheet>
    )
  }
  if (sheet.kind === 'add') {
    const { food } = sheet
    const confirm = (amount: EntryAmount) => { draft.addItem(food, amount); onClose() }
    return <QuantitySheet key={food.id} food={food} onConfirm={confirm} onClose={onClose} />
  }
  const { item } = sheet
  return (
    <QuantitySheet
      key={item.key}
      food={item.food}
      initialServing={item.serving_label}
      initialQuantity={item.quantity}
      confirmLabel="Update"
      onConfirm={amount => { draft.updateItem(item.key, amount); onClose() }}
      onClose={onClose}
    />
  )
}

function MealTotal({ items }: { items: MealDraftItem[] }) {
  const { kcal, protein_g } = mealItemsMacros(items)
  return (
    <p className="t-value-sm">
      {formatKcal(kcal)}
      <span className="t-caption text-secondary"> kcal · {formatProtein(protein_g)}</span>
    </p>
  )
}

interface FoodsSectionProps {
  draft: MealDraft
  onEdit: (item: MealDraftItem) => void
  onAdd: () => void
}

function ItemList({ draft, onEdit }: Omit<FoodsSectionProps, 'onAdd'>) {
  const { items } = draft
  if (items.length === 0) return <p className="t-caption px-1">Add the foods you usually eat together.</p>
  return (
    <Card padding="none">
      <ol className="divide-y divide-border">
        {items.map((item, index) => (
          <SavedMealItemRow
            key={item.key}
            item={item}
            isFirst={index === 0}
            isLast={index === items.length - 1}
            onEdit={() => onEdit(item)}
            onMove={offset => draft.moveItem(index, offset)}
            onRemove={() => draft.removeItem(item.key)}
          />
        ))}
      </ol>
    </Card>
  )
}

function FoodsSection({ draft, onEdit, onAdd }: FoodsSectionProps) {
  return (
    <section className="space-y-2" aria-labelledby="meal-foods-heading">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="meal-foods-heading" className="t-label text-secondary">Foods</h2>
        {draft.items.length > 0 && <MealTotal items={draft.items} />}
      </div>
      <ItemList draft={draft} onEdit={onEdit} />
      <Button
        variant="secondary"
        disabled={!canAddDraftItem(draft.items)}
        leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
        onClick={onAdd}
      >
        Add food
      </Button>
    </section>
  )
}

function MealNameField({ name, onChange }: { name: string; onChange: (name: string) => void }) {
  return (
    <label className="block">
      <span className="t-label text-secondary">Name</span>
      <Input
        className="mt-1"
        value={name}
        maxLength={MAX_SAVED_MEAL_NAME_LENGTH}
        placeholder="e.g. Usual breakfast"
        onChange={event => onChange(event.target.value)}
      />
    </label>
  )
}

interface SavedMealEditorProps {
  // null when creating a new meal.
  meal: SavedMeal | null
}

export function SavedMealEditor({ meal }: SavedMealEditorProps) {
  const draft = useMealDraft(meal)
  const actions = useSavedMealActions(meal?.id ?? null)
  const [sheet, setSheet] = useState<EditorSheet | null>(null)
  const canSave = canSaveMealDraft(draft.name, draft.items)

  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-4">
      <header className="flex items-center gap-2 pt-4">
        <BackButton fallbackHref="/nutrition/meals" />
        <h1 className="t-title-1 truncate">{meal ? 'Edit meal' : 'New meal'}</h1>
      </header>
      <MealNameField name={draft.name} onChange={draft.setName} />
      <FoodsSection draft={draft} onEdit={item => setSheet({ kind: 'edit', item })} onAdd={() => setSheet({ kind: 'search' })} />
      <div className="space-y-3 pt-2">
        <Button
          disabled={!canSave}
          loading={actions.isBusy}
          onClick={() => actions.save(savedMealInputFromDraft(draft.name, draft.items))}
        >
          Save meal
        </Button>
        {meal && (
          <Button variant="destructive" disabled={actions.isBusy} onClick={() => { void actions.remove(meal.name) }}>
            Delete meal
          </Button>
        )}
      </div>
      {sheet && <ActiveSheet sheet={sheet} draft={draft} onOpen={setSheet} onClose={() => setSheet(null)} />}
    </div>
  )
}
