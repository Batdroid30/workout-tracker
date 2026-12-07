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
