import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HistoryAverageCard } from './HistoryAverageCard'
import { HistoryDayRow } from './HistoryDayRow'
import type { DayTotal } from '@/lib/nutrition/history'

const TODAY = '2026-12-08'
const TARGETS = { calories: 2200, proteinG: 160, isCustom: false }

function day(overrides: Partial<DayTotal> = {}): DayTotal {
  return { date: '2026-12-01', entryCount: 4, kcal: 1950.4, protein_g: 140, ...overrides }
}

function renderRow(dayTotal: DayTotal, targets: typeof TARGETS | null = TARGETS): string {
  return renderToStaticMarkup(<ul><HistoryDayRow day={dayTotal} targets={targets} today={TODAY} /></ul>)
}

describe('HistoryDayRow', () => {
  it('shows Not logged for a day with no entries', () => {
    const markup = renderRow(day({ entryCount: 0, kcal: 0, protein_g: 0 }))
    expect(markup).toContain('Not logged')
    expect(markup).not.toContain('kcal')
  })

  it('shows kcal and protein against targets', () => {
    const markup = renderRow(day())
    expect(markup).toContain('1,950 / 2,200 kcal')
    expect(markup).toContain('140 / 160 g protein')
  })

  it('links to that day in the diary', () => {
    expect(renderRow(day())).toContain('href="/nutrition?date=2026-12-01"')
  })

  it('keeps the visible text as the link name', () => {
    expect(renderRow(day())).not.toContain('aria-label')
  })

  it('shows totals without targets when they cannot be calculated', () => {
    const markup = renderRow(day(), null)
    expect(markup).toContain('1,950 kcal')
    expect(markup).toContain('140 g protein')
    expect(markup).not.toContain(' / ')
  })

  it('shows going over the target in neutral text', () => {
    const markup = renderRow(day({ kcal: 2500 }))
    expect(markup).toContain('2,500 / 2,200 kcal')
    expect(markup).not.toContain('negative')
  })

  it('names recent days relative to today', () => {
    expect(renderRow(day({ date: TODAY }))).toContain('Today')
  })
})

describe('HistoryAverageCard', () => {
  it('asks for a few logged days when there is no average', () => {
    const markup = renderToStaticMarkup(<HistoryAverageCard average={null} targets={TARGETS} />)
    expect(markup).toContain('Log a few days to see your average')
  })

  it('shows the average against targets and how many days it covers', () => {
    const average = { kcal: 2050, protein_g: 150, loggedDays: 5 }
    const markup = renderToStaticMarkup(<HistoryAverageCard average={average} targets={TARGETS} />)
    expect(markup).toContain('2,050 / 2,200 kcal')
    expect(markup).toContain('150 / 160 g protein')
    expect(markup).toContain('5 logged days')
  })

  it('shows the average alone and links to the account when targets are missing', () => {
    const average = { kcal: 2050, protein_g: 150, loggedDays: 1 }
    const markup = renderToStaticMarkup(<HistoryAverageCard average={average} targets={null} />)
    expect(markup).toContain('2,050 kcal')
    expect(markup).toContain('1 logged day')
    expect(markup).toContain('href="/account"')
  })
})
