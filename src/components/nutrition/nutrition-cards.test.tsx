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

import type { FoodSearchState } from '@/lib/nutrition/food-search'
import { CreateFoodSheet, DaySummaryCard, DiaryLinks, FoodResultRow, MealSection, QuantitySheet, QuickAddSheet } from '.'
import { SearchResults } from './SearchResults'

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
    expect(markup).toContain('1.5 katori')
    expect(markup).toContain('210')
    expect(markup).toContain('11.2 g protein')
    expect(markup).toContain('<span class="sr-only">Edit </span>Dal tadka')
    expect(markup).not.toContain('aria-label="Edit Dal tadka"')
  })

  it('rounds unrounded saved-meal snapshots to whole kcal', () => {
    const fromSavedMeal = { ...DAL, kcal: 185.8, protein_g: 6.333333 }
    const markup = renderToStaticMarkup(
      <MealSection meal="lunch" entries={[fromSavedMeal, { ...DAL, id: 'entry-2', kcal: 161.8 }]} date="2026-12-08" hasYesterday={false} />,
    )
    expect(markup).not.toMatch(/\d\.\d<span[^>]*> kcal/)
    expect(markup).toMatch(/186<span[^>]*> kcal/)
    expect(markup).toMatch(/162<span[^>]*> kcal/)
    expect(markup).toMatch(/348<span[^>]*> kcal/)
    expect(markup).toContain('6.3 g protein')
  })
})

describe('SearchResults', () => {
  const noMatch: FoodSearchState = { status: 'done', foods: [] }

  it('points to Create food when the screen has one', () => {
    const markup = renderToStaticMarkup(<SearchResults state={noMatch} onPick={vi.fn()} onRetry={vi.fn()} />)
    expect(markup).toContain('No foods match. Try another name, or create the food.')
  })

  it('drops the create hint where there is no Create food button', () => {
    const markup = renderToStaticMarkup(
      <SearchResults state={noMatch} onPick={vi.fn()} onRetry={vi.fn()} canCreateFood={false} />,
    )
    expect(markup).toContain('No foods match. Try another name.')
    expect(markup).not.toContain('create the food')
  })
})

describe('CreateFoodSheet', () => {
  const offPrefill = {
    fields: { name: 'MuscleBlaze Whey', basis: 'per100g' as const, servingLabel: '', servingGrams: '', kcal: '391.6', protein: '70', carbs: '', fat: '5.2' },
    barcode: '8906116953181',
    fromOff: true,
    missing: ['carbs_g' as const],
  }

  it('shows Open Food Facts values for review, with the credit', () => {
    const markup = renderToStaticMarkup(<CreateFoodSheet prefill={offPrefill} isPending={false} onSubmit={vi.fn()} onClose={vi.fn()} />)
    expect(markup).toContain('From Open Food Facts. Check against the label.')
    expect(markup).toContain('Product data © Open Food Facts contributors (ODbL)')
    expect(markup).toContain('value="MuscleBlaze Whey"')
    expect(markup).toContain('Carbs not on Open Food Facts — check the label.')
  })

  it('asks for the label when the product was not found, without the credit', () => {
    const notFound = { ...offPrefill, fromOff: false, missing: [] }
    const markup = renderToStaticMarkup(<CreateFoodSheet prefill={notFound} isPending={false} onSubmit={vi.fn()} onClose={vi.fn()} />)
    expect(markup).toContain('Not found. Type the values from the label and we&#x27;ll remember this barcode.')
    expect(markup).not.toContain('Open Food Facts contributors')
  })

  it('ties each visible label to its input', () => {
    const markup = renderToStaticMarkup(<CreateFoodSheet isPending={false} onSubmit={vi.fn()} onClose={vi.fn()} />)
    for (const label of ['Name', 'Calories (kcal)']) {
      const match = markup.match(new RegExp(`<label for="([^"]+)"[^>]*><span[^>]*>${label.replace(/[()]/g, '\\$&')}</span><input[^>]*id="([^"]+)"`))
      expect(match, label).not.toBeNull()
      expect(match?.[1]).toBe(match?.[2])
    }
  })
})

describe('QuickAddSheet', () => {
  it('ties the calories label to its input', () => {
    const target = { date: '2026-12-08', meal: 'lunch' as const }
    const markup = renderToStaticMarkup(<QuickAddSheet target={target} isPending={false} onSubmit={vi.fn()} onClose={vi.fn()} />)
    const match = markup.match(/<label for="([^"]+)"[^>]*><span[^>]*>Calories \(kcal\)<\/span><input[^>]*id="([^"]+)"/)
    expect(match).not.toBeNull()
    expect(match?.[1]).toBe(match?.[2])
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
  it('offers delete only when given a delete handler', () => {
    expect(renderToStaticMarkup(<FoodResultRow food={ROTI} onPick={vi.fn()} />)).not.toContain('Delete Roti')
    expect(renderToStaticMarkup(<FoodResultRow food={ROTI} onPick={vi.fn()} onDelete={vi.fn()} />)).toContain('aria-label="Delete Roti"')
  })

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
