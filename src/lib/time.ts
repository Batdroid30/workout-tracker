// Times shown during a workout are worked out from timestamps, never counted
// tick by tick, so they're right after the phone has been asleep.

const MS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const MINUTES_PER_HOUR = 60

const pad = (value: number) => String(value).padStart(2, '0')

// "1:14" under an hour, "1:02:05" from an hour.
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / MS_PER_SECOND))
  const seconds = totalSeconds % SECONDS_PER_MINUTE
  const totalMinutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE)
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR)
  if (hours === 0) return `${totalMinutes}:${pad(seconds)}`
  return `${hours}:${pad(totalMinutes % MINUTES_PER_HOUR)}:${pad(seconds)}`
}

export function restRemainingMs(rest: { endsAt: number } | null, now: number): number | null {
  if (!rest) return null
  return Math.max(0, rest.endsAt - now)
}

/** "YYYY-MM-DD" for the calendar day in a time zone (the runtime's own zone when none is given). */
export function localDateString(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

// Compares calendar days where the lifter is, not on the server's UTC clock.
export function isSameLocalDay(iso: string, now: Date, timeZone?: string): boolean {
  return localDateString(new Date(iso), timeZone) === localDateString(now, timeZone)
}

/** A "YYYY-MM-DD" date moved by whole days. */
export function shiftDateString(date: string, days: number): string {
  const shifted = new Date(`${date}T12:00:00Z`)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted.toISOString().slice(0, 10)
}

// The phone sends its time zone in this cookie so the server can tell what
// day it is for the lifter (readiness is logged per calendar day).
export const TIME_ZONE_COOKIE = 'tz'
const MAX_TIME_ZONE_LENGTH = 64

/** The value when it's a real IANA time zone ("Asia/Kolkata"), else null. */
export function toTimeZone(value: string | undefined): string | null {
  if (!value || value.length > MAX_TIME_ZONE_LENGTH) return null
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value })
    return value
  } catch {
    // RangeError: not a time zone this runtime knows, so it's treated as unset.
    return null
  }
}

const MS_PER_DAY = 86_400_000

/** Whole days from a "YYYY-MM-DD" calendar date (read as UTC midnight) to now. */
export function daysSince(date: string, now: Date): number {
  return Math.floor((now.getTime() - new Date(`${date}T00:00:00Z`).getTime()) / MS_PER_DAY)
}
