import { describe, expect, it } from 'vitest'
import { diaryDayLabel, diaryFullDate, isAfterDate, shiftDate } from './dates'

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

describe('diaryDayLabel', () => {
  it('names today and yesterday', () => {
    expect(diaryDayLabel('2026-12-08', '2026-12-08')).toBe('Today')
    expect(diaryDayLabel('2026-12-07', '2026-12-08')).toBe('Yesterday')
  })

  it('shows weekday and date for older days', () => {
    expect(diaryDayLabel('2026-12-01', '2026-12-08')).toBe('Tue 1 Dec')
  })
})

describe('diaryFullDate', () => {
  it('spells the date out whatever the device time zone', () => {
    expect(diaryFullDate('2026-12-08')).toBe('Tuesday 8 December 2026')
  })
})
