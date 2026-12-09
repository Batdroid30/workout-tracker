import { calculateNutritionTargets } from '@/lib/algorithms'
import type { Profile } from '@/types/database'

export interface ResolvedTargets {
  calories: number
  proteinG: number
  isCustom: boolean
}

type ComputedTargets = ReturnType<typeof calculateNutritionTargets>

function computeFromProfile(profile: Profile, latestWeightKg: number | null): ComputedTargets {
  const { height_cm, age_years, sex } = profile
  if (latestWeightKg === null || height_cm === null || age_years === null || sex === null) return null
  return calculateNutritionTargets({
    weightKg: latestWeightKg,
    heightCm: height_cm,
    ageYears: age_years,
    sex,
    weeklyGoalSessions: profile.weekly_goal_sessions,
    trainingPhase: profile.training_phase,
  })
}

// Each override wins independently, so a lifter can pin calories and keep computed protein.
export function resolveNutritionTargets(
  profile: Profile | null,
  latestWeightKg: number | null,
): ResolvedTargets | null {
  if (!profile) return null
  const calorieOverride = profile.calorie_target_override
  const proteinOverride = profile.protein_target_override
  const isCustom = calorieOverride !== null || proteinOverride !== null

  // Skip the computation entirely when both fields are overridden: stats may be missing.
  const computed = calorieOverride !== null && proteinOverride !== null
    ? null
    : computeFromProfile(profile, latestWeightKg)

  const calories = calorieOverride ?? computed?.targetCalories
  const proteinG = proteinOverride ?? computed?.proteinGrams
  if (calories === undefined || proteinG === undefined) return null
  return { calories, proteinG, isCustom }
}

// What clearing the overrides would return to; the account form shows these as placeholders.
export function resolveCalculatedTargets(
  profile: Profile | null,
  latestWeightKg: number | null,
): ResolvedTargets | null {
  if (!profile) return null
  return resolveNutritionTargets(
    { ...profile, calorie_target_override: null, protein_target_override: null },
    latestWeightKg,
  )
}
