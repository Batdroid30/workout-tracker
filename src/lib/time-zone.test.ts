import { describe, it, expect, vi, beforeEach } from 'vitest'

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }))

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (cookie.value === undefined ? undefined : { value: cookie.value }) }),
}))

import { getLifterTimeZone, getLifterToday } from './time-zone'

// 02:00 on 29 Nov in India; still 28 Nov in UTC.
const EARLY_MORNING_INDIA = new Date('2026-11-28T20:30:00Z')

describe('lifter time zone', () => {
  beforeEach(() => { cookie.value = undefined })

  it("uses the phone's time zone for today", async () => {
    cookie.value = 'Asia/Kolkata'
    expect(await getLifterTimeZone()).toBe('Asia/Kolkata')
    expect(await getLifterToday(EARLY_MORNING_INDIA)).toBe('2026-11-29')
  })

  it('falls back to UTC before the phone has sent its time zone', async () => {
    expect(await getLifterToday(EARLY_MORNING_INDIA)).toBe('2026-11-28')
  })

  it('ignores a cookie that is not a real time zone', async () => {
    cookie.value = 'Mars/Olympus'
    expect(await getLifterTimeZone()).toBe('UTC')
  })
})
