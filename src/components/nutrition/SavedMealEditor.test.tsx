import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Food, SavedMeal } from '@/types/nutrition'

vi.mock('@/providers/ToastProvider', () => ({ useToast: () => ({ error: vi.fn() }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }))
vi.mock('@/providers/DialogProvider', () => ({ useDialog: () => ({ confirm: vi.fn() }) }))
vi.mock('@/app/(app)/nutrition/actions', () => ({
  saveMealAction: vi.fn(),
  deleteSavedMealAction: vi.fn(),
  searchFoodsAction: vi.fn(),
}))

import { SavedMealEditor } from './SavedMealEditor'

const ROTI: Food = {
  id: '6f1c1b9e-3333-4c8e-9d7a-000000000003',
  name: 'Roti',
  aliases: ['chapati'],
  source: 'indb',
  is_verified: true,
  created_by: null,
  kcal: 300,
  protein_g: 9,
  carbs_g: 55,
  fat_g: 4,
  fiber_g: null,
  servings: [{ id: 'serving-roti', label: '1 roti', grams: 40 }],
}

const DAL: Food = {
  ...ROTI,
  id: '6f1c1b9e-4444-4c8e-9d7a-000000000004',
  name: 'Dal tadka',
  aliases: [],
  kcal: 100,
  protein_g: 5,
  servings: [{ id: 'serving-dal', label: '1 katori', grams: 150 }],
}

// 2 roti = 80 g → 240 kcal; 1 katori dal = 150 g → 150 kcal.
const BREAKFAST: SavedMeal = {
  id: '6f1c1b9e-5555-4c8e-9d7a-000000000005',
  name: 'Usual breakfast',
  items: [
    { id: 'item-roti', food: ROTI, serving_label: '1 roti', quantity: 2, grams: 80, position: 0 },
    { id: 'item-dal', food: DAL, serving_label: '1 katori', quantity: 1, grams: 150, position: 1 },
  ],
}

function isSaveDisabled(markup: string): boolean {
  const match = markup.match(/<button([^>]*)>(?:(?!<\/button>).)*Save meal<\/button>/)
  if (!match) throw new Error('Save meal button not found')
  return /\sdisabled=""/.test(match[1])
}

describe('SavedMealEditor', () => {
  it('lists the items and shows their summed kcal', () => {
    const markup = renderToStaticMarkup(<SavedMealEditor meal={BREAKFAST} />)
    expect(markup).toContain('Roti')
    expect(markup).toContain('2 × 1 roti')
    expect(markup).toContain('Dal tadka')
    expect(markup).toMatch(/390<span[^>]*> kcal/)
    expect(isSaveDisabled(markup)).toBe(false)
  })

  it('disables Save when the name is empty', () => {
    const markup = renderToStaticMarkup(<SavedMealEditor meal={{ ...BREAKFAST, name: '  ' }} />)
    expect(isSaveDisabled(markup)).toBe(true)
  })

  it('disables Save when there are no items', () => {
    const markup = renderToStaticMarkup(<SavedMealEditor meal={{ ...BREAKFAST, items: [] }} />)
    expect(isSaveDisabled(markup)).toBe(true)
  })

  it('starts a new meal empty, with no Delete', () => {
    const markup = renderToStaticMarkup(<SavedMealEditor meal={null} />)
    expect(markup).toContain('New meal')
    expect(isSaveDisabled(markup)).toBe(true)
    expect(markup).not.toContain('Delete meal')
  })

  it('offers Delete and reorder controls for an existing meal', () => {
    const markup = renderToStaticMarkup(<SavedMealEditor meal={BREAKFAST} />)
    expect(markup).toContain('Delete meal')
    expect(markup).toContain('aria-label="Move Roti down"')
    expect(markup).toContain('aria-label="Remove Dal tadka"')
  })
})
