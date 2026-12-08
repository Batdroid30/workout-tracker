// Diary dates are plain YYYY-MM-DD strings. UTC arithmetic keeps shifts immune to
// the device time zone and daylight saving changes.
export function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted.toISOString().slice(0, 10)
}

// ISO dates sort lexicographically, so string comparison is correct.
export function isAfterDate(date: string, other: string): boolean {
  return date > other
}

function formatUtcDate(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
}

// en-GB puts a comma after the weekday ("Tue, 1 Dec"); the diary header reads cleaner without it.
function withoutComma(label: string): string {
  return label.replace(',', '')
}

export function diaryDayLabel(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === shiftDate(today, -1)) return 'Yesterday'
  return withoutComma(formatUtcDate(date, { weekday: 'short', day: 'numeric', month: 'short' }))
}

export function diaryFullDate(date: string): string {
  return withoutComma(formatUtcDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
}
