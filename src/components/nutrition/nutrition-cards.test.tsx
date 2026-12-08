import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import type { Food, FoodLogEntry, Macros } from '@/types/nutrition'

vi.mock('@/providers/ToastProvider', () => ({ useToast: () => ({ error: vi.fn() }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/app/(app)/nutrition/actions', () => ({
  updateEntryAction: vi.fn(),
  deleteEntryAction: vi.fn(),
  copyMealAction: vi.fn(),
  saveMealAction: vi.fn(),
  searchFoodsAction: vi.fn(),
  addEntryAction: vi.fn(),
  quickAddAction: vi.fn(),
  createFoodAction: vi.fn(),
  logSavedMealAction: vi.fn(),
}))
vi.mock('@/providers/DialogProvider', () => ({ useDialog: () => ({ confirm: vi.fn() }) }))
// The real sheet waits for hydration before portalling, so static markup would be empty.
vi.mock('@/components/ui/BottomSheet', () => ({
  BottomSheet: ({ title, children }: { title?: string; children: ReactNode }) => (
    <div>
      {title}
      {children}
    </div>
  ),
}))

import { DaySummaryCard, DiaryLinks, FoodResultRow, MealSection, QuantitySheet } from '.'

const TARGETS = { calories: 2000, proteinG: 150, isCustom: false }

function totals(kcal: number): Macros {
  return { kcal, protein_g: 120, carbs_g: 210, fat_g: 60 }
}

const DAL: FoodLogEntry = {
  id: '6f1c1b9e-1111-4c8e-9d7a-000000000001',
  logged_on: '2026-12-08',
  meal: 'lunch',
  food_id: '6f1c1b9e-2222-4c8e-9d7a-000000000002',
  name: 'Dal tadka',
  serving_label: '1 katori',
  quantity: 1.5,
  grams: 225,
  kcal: 210,
  protein_g: 11.2,
  carbs_g: 27,
  fat_g: 6.1,
}

describe('DaySummaryCard', () => {
  it('shows what is left of the calorie target', () => {
    const markup = renderToStaticMarkup(<DaySummaryCard totals={totals(1800)} targets={TARGETS} />)
    expect(markup).toContain('200 left')
  })

  it('shows going over in neutral text, never red', () => {
    const markup = renderToStaticMarkup(<DaySummaryCard totals={totals(2300)} targets={TARGETS} />)
    expect(markup).toContain('300 over')
    expect(markup).not.toMatch(/text-danger|text-negative|bg-negative|red-/)
  })

  it('shows totals and a link to the account when targets are unknown', () => {
    const markup = renderToStaticMarkup(<DaySummaryCard totals={totals(1800)} targets={null} />)
    expect(markup).toContain('1,800')
    expect(markup).toContain('href="/account"')
    expect(markup).not.toContain('left')
  })
})

describe('MealSection', () => {
  it('offers Add food for an empty meal', () => {
    const markup = renderToStaticMarkup(
      <MealSection meal="breakfast" entries={[]} date="2026-12-08" hasYesterday={false} />,
    )
    expect(markup).toContain('Breakfast')
    expect(markup).toContain('Add food')
    expect(markup).toContain('href="/nutrition/add?date=2026-12-08&amp;meal=breakfast"')
  })

  it('lists entries with serving, kcal and protein', () => {
    const markup = renderToStaticMarkup(
      <MealSection meal="lunch" entries={[DAL]} date="2026-12-08" hasYesterday={false} />,
    )
    expect(markup).toContain('Dal tadka')
    expect(markup).toContain('1.5 × 1 katori')
    expect(markup).toContain('210')
    expect(markup).toContain('11.2 g protein')
  })
})

describe('DiaryLinks', () => {
  it('links to history and saved meals and credits the data sources', () => {
    const markup = renderToStaticMarkup(<DiaryLinks />)
    expect(markup).toContain('href="/nutrition/history"')
    expect(markup).toContain('href="/nutrition/meals"')
    expect(markup).toContain('Food data: Indian Nutrient Databank (INDB), ICMR-NIN IFCT 2017, USDA FoodData Central.')
  })
})

const ROTI: Food = {
  id: '6f1c1b9e-3333-4c8e-9d7a-000000000003',
  name: 'Roti',
  aliases: [],
  source: 'indb',
  is_verified: true,
  created_by: null,
  kcal: 120,
  protein_g: 3.1,
  carbs_g: 18.2,
  fat_g: 3.7,
  fiber_g: null,
  servings: [{ id: 'serving-1', label: '1 roti', grams: 40 }],
}

describe('FoodResultRow', () => {
  it('shows a verified food with kcal for its first serving', () => {
    const markup = renderToStaticMarkup(<FoodResultRow food={ROTI} onPick={vi.fn()} />)
    expect(markup).toContain('Roti')
    expect(markup).toContain('Verified')
    expect(markup).toContain('1 roti')
    expect(markup).toMatch(/48<span[^>]*> kcal/)
  })

  it('marks the lifter’s own food and shows kcal per 100 g without servings', () => {
    const mine = { ...ROTI, source: 'user' as const, is_verified: false, servings: [] }
    const markup = renderToStaticMarkup(<FoodResultRow food={mine} onPick={vi.fn()} />)
    expect(markup).toContain('My food')
    expect(markup).not.toContain('Verified')
    expect(markup).toContain('100 g')
    expect(markup).toMatch(/120<span[^>]*> kcal/)
  })
})

describe('QuantitySheet', () => {
  it('previews the kcal for the chosen serving and quantity', () => {
    const markup = renderToStaticMarkup(
      <QuantitySheet food={ROTI} initialServing="1 roti" initialQuantity={2} onConfirm={vi.fn()} onClose={vi.fn()} />,
    )
    expect(markup).toContain('1 roti')
    expect(markup).toMatch(/96<span[^>]*> kcal/)
    expect(markup).toContain('Add')
  })
})
