import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/supabase/middleware', () => ({ updateSession: vi.fn() }))

import { config } from './proxy'

// Next matches the whole path against the matcher, like an anchored regex.
const runsProxy = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path)

describe('proxy matcher', () => {
  it('checks the session on pages and server actions', () => {
    expect(runsProxy('/dashboard')).toBe(true)
    expect(runsProxy('/login')).toBe(true)
    expect(runsProxy('/progress/more')).toBe(true)
  })

  it('skips files the browser fetches on every page load', () => {
    // Each of these ran a session refresh; with a dead session that was six
    // refreshes per page, enough to hit Supabase's rate limit.
    expect(runsProxy('/manifest.json')).toBe(false)
    expect(runsProxy('/icons/icon-192.png')).toBe(false)
    expect(runsProxy('/icons/apple-icon-180.png')).toBe(false)
    expect(runsProxy('/logo.svg')).toBe(false)
    expect(runsProxy('/_next/static/chunks/app.js')).toBe(false)
    expect(runsProxy('/favicon.ico')).toBe(false)
  })
})
