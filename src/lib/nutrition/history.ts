export interface DayTotal {
  date: string
  entryCount: number
  kcal: number
  protein_g: number
}

// Days with nothing logged are skipped: an untracked day is missing data, not a 0 kcal day.
export function averageLoggedDays(
  days: readonly DayTotal[],
): { kcal: number; protein_g: number; loggedDays: number } | null {
  const loggedDays = days.filter(day => day.entryCount > 0)
  if (loggedDays.length === 0) return null
  const kcalTotal = loggedDays.reduce((sum, day) => sum + day.kcal, 0)
  const proteinTotal = loggedDays.reduce((sum, day) => sum + day.protein_g, 0)
  return {
    kcal: Math.round(kcalTotal / loggedDays.length),
    protein_g: Math.round(proteinTotal / loggedDays.length),
    loggedDays: loggedDays.length,
  }
}
