import { MEALS, type FoodLogEntry, type Macros, type Meal } from '@/types/nutrition'

const ZERO_MACROS: Macros = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10
}

export function gramsFor(quantity: number, servingGrams: number): number {
  return quantity * servingGrams
}

export function macrosForGrams(per100g: Macros, grams: number): Macros {
  const factor = grams / 100
  return {
    kcal: Math.round(per100g.kcal * factor),
    protein_g: roundToOneDecimal(per100g.protein_g * factor),
    carbs_g: roundToOneDecimal(per100g.carbs_g * factor),
    fat_g: roundToOneDecimal(per100g.fat_g * factor),
  }
}

// Rounds after summing so floating point drift (1.1 + 0.2) never reaches the UI.
export function sumMacros(entries: readonly Macros[]): Macros {
  const total = entries.reduce<Macros>(
    (running, entry) => ({
      kcal: running.kcal + entry.kcal,
      protein_g: running.protein_g + entry.protein_g,
      carbs_g: running.carbs_g + entry.carbs_g,
      fat_g: running.fat_g + entry.fat_g,
    }),
    ZERO_MACROS,
  )
  return {
    kcal: Math.round(total.kcal),
    protein_g: roundToOneDecimal(total.protein_g),
    carbs_g: roundToOneDecimal(total.carbs_g),
    fat_g: roundToOneDecimal(total.fat_g),
  }
}

export function totalsByMeal(entries: readonly FoodLogEntry[]): Record<Meal, Macros> {
  const totals = {} as Record<Meal, Macros>
  for (const meal of MEALS) {
    totals[meal] = sumMacros(entries.filter(entry => entry.meal === meal))
  }
  return totals
}
