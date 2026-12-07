import { describe, expect, it } from 'vitest'
import { isAfterDate, shiftDate } from './dates'

describe('shiftDate', () => {
  it('crosses a month boundary backwards', () => {
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('crosses a year boundary forwards', () => {
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('isAfterDate', () => {
  it('compares calendar dates', () => {
    expect(isAfterDate('2026-12-06', '2026-12-05')).toBe(true)
    expect(isAfterDate('2026-12-05', '2026-12-05')).toBe(false)
  })
})
