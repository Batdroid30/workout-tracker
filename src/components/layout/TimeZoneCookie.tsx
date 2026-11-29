'use client'

import { useEffect } from 'react'
import { TIME_ZONE_COOKIE } from '@/lib/time'

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365

/** Tells the server the phone's time zone, so "today" means the lifter's day, not UTC's. */
export function TimeZoneCookie() {
  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(timeZone)}`
    if (document.cookie.split('; ').includes(cookie)) return
    document.cookie = `${cookie}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`
  }, [])

  return null
}
