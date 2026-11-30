import { describe, it, expect } from 'vitest'
import { daysSince, formatDuration, isSameLocalDay, localDateString, restRemainingMs, shiftDateString, toTimeZone } from './time'

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [74_000, '1:14'],
    [3_725_000, '1:02:05'],
    [-5_000, '0:00'],
  ])('formats %i ms as %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text)
  })
})

describe('restRemainingMs', () => {
  const now = 1_000_000

  it('is zero once rest has run out, however long ago', () => {
    expect(restRemainingMs({ endsAt: now - 600_000 }, now)).toBe(0)
  })

  it('counts down to the end time', () => {
    expect(restRemainingMs({ endsAt: now + 30_000 }, now)).toBe(30_000)
  })

  it('has nothing to count without a rest', () => {
    expect(restRemainingMs(null, now)).toBeNull()
  })
})

describe('isSameLocalDay', () => {
  // Pinned to India (UTC+5:30): a late workout falls on the next UTC date.
  const lateWorkout = '2026-11-20T18:00:00Z' // 23:30 IST on the 20th
  const inZone = (iso: string) => new Date(iso)

  it('treats a workout at 23:30 as today until local midnight', () => {
    expect(isSameLocalDay(lateWorkout, inZone('2026-11-20T18:20:00Z'), 'Asia/Kolkata')).toBe(true)
  })

  it('moves on at local midnight', () => {
    expect(isSameLocalDay(lateWorkout, inZone('2026-11-20T18:31:00Z'), 'Asia/Kolkata')).toBe(false)
  })

  it('uses the device time zone by default', () => {
    const now = new Date()
    expect(isSameLocalDay(now.toISOString(), now)).toBe(true)
  })
})

describe('daysSince', () => {
  it('counts whole UTC days from a calendar date to now', () => {
    expect(daysSince('2026-11-25', new Date('2026-11-28T10:00:00Z'))).toBe(3)
    expect(daysSince('2026-11-28', new Date('2026-11-28T23:59:00Z'))).toBe(0)
  })
})

describe('localDateString', () => {
  it('names the calendar day where the lifter is', () => {
    // 02:00 in India is still the previous evening in UTC.
    const earlyMorningIndia = new Date('2026-11-28T20:30:00Z')
    expect(localDateString(earlyMorningIndia, 'Asia/Kolkata')).toBe('2026-11-29')
    expect(localDateString(earlyMorningIndia, 'UTC')).toBe('2026-11-28')
  })
})

describe('shiftDateString', () => {
  it('moves a calendar date by whole days across month ends', () => {
    expect(shiftDateString('2026-12-02', -7)).toBe('2026-11-25')
  })
})

describe('toTimeZone', () => {
  it('accepts a real time zone and rejects anything else', () => {
    expect(toTimeZone('Asia/Kolkata')).toBe('Asia/Kolkata')
    expect(toTimeZone('Not/AZone')).toBeNull()
    expect(toTimeZone(undefined)).toBeNull()
    expect(toTimeZone('x'.repeat(200))).toBeNull()
  })
})
