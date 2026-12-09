import { describe, expect, it } from 'vitest'
import { averageLoggedDays } from './history'

describe('averageLoggedDays', () => {
  it('skips days with zero entries', () => {
    const days = [
      { date: '2026-12-03', entryCount: 0, kcal: 0, protein_g: 0 },
      { date: '2026-12-04', entryCount: 3, kcal: 2000, protein_g: 150 },
      { date: '2026-12-05', entryCount: 2, kcal: 2200, protein_g: 130 },
    ]
    expect(averageLoggedDays(days)).toEqual({ kcal: 2100, protein_g: 140, loggedDays: 2 })
  })

  it('returns null when nothing was logged', () => {
    expect(averageLoggedDays([{ date: '2026-12-03', entryCount: 0, kcal: 0, protein_g: 0 }])).toBeNull()
  })
})
